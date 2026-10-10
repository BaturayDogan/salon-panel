import test from 'node:test';
import assert from 'node:assert/strict';
import {channelCredentials, channelReadiness} from '../src/server/whatsapp/channel-config.mjs';
import {prepareTextReply, cloudReplyTransport} from '../src/server/whatsapp/cloud-client.mjs';

const org = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', other = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const channel = {id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', organization_id: org, waba_id: '100', phone_number_id: '200', active: true};
const now = Date.parse('2026-10-10T12:00:00Z');
const incoming = {organization_id: org, channel_id: channel.id, message_id: 'wamid.incoming', sender: '905551112233', sent_at: new Date(now - 60000).toISOString()};
const entry = {channel_id: channel.id, organization_id: org, waba_id: '100', phone_number_id: '200', access_token: 'fixture-token-not-a-real-secret'};
const credentials = JSON.stringify([entry]);
const input = extra => ({channel, incoming, organizationId: org, text: 'Test yanıtı', now, ...extra});

test('shop credentials require exact channel, organization, WABA and phone mapping', () => {
  assert.equal(channelCredentials(credentials, channel).accessToken, entry.access_token);
  assert.equal(channelCredentials('[]', channel), null);
  for (const patch of [{organization_id: other}, {waba_id: '999'}, {phone_number_id: '999'}]) {
    assert.throws(() => channelCredentials(JSON.stringify([{...entry, ...patch}]), channel), /channel_mismatch/);
  }
  for (const raw of ['{secret', '{}', JSON.stringify([entry, entry]), JSON.stringify([{...entry, access_token: 'invalid\r\nheader'}])]) {
    assert.throws(() => channelCredentials(raw, channel), /invalid_credentials/);
  }
  const second = {id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', organization_id: other, waba_id: '300', phone_number_id: '400', active: true};
  const both = JSON.stringify([entry, {channel_id: second.id, organization_id: other, waba_id: '300', phone_number_id: '400', access_token: 'second-shop-token-not-real'}]);
  assert.equal(channelCredentials(both, second).accessToken, 'second-shop-token-not-real');
  assert.equal(channelCredentials(both, channel).accessToken, entry.access_token);
});

test('readiness exposes no secrets and never claims a live connection', () => {
  const options = {channel, credentials, webhookEnabled: true, webhookConfigured: true};
  assert.equal(channelReadiness(options).state, 'configured');
  assert.match(channelReadiness(options).label, /Canlı test gerekli/);
  assert.doesNotMatch(JSON.stringify(channelReadiness(options)), /fixture-token/);
  assert.equal(channelReadiness({...options, credentials: 'bad'}).state, 'configuration_error');
  assert.equal(channelReadiness({...options, credentials: '[]'}).state, 'receive_only');
  assert.equal(channelReadiness({...options, webhookEnabled: false}).state, 'setup');
  assert.equal(channelReadiness({...options, channel: {...channel, active: false}}).state, 'inactive');
});

test('reply derives recipient from scoped incoming message and checks the 24h window', () => {
  assert.equal(prepareTextReply(input()).to, incoming.sender);
  for (const patch of [{organizationId: other}, {channel: {...channel, active: false}}, {incoming: {...incoming, channel_id: 'foreign'}}, {incoming: {...incoming, organization_id: other}}]) {
    assert.throws(() => prepareTextReply(input(patch)), /reply_forbidden/);
  }
  for (const sent_at of ['invalid', new Date(now + 1).toISOString(), new Date(now - 86400000).toISOString()]) {
    assert.throws(() => prepareTextReply(input({incoming: {...incoming, sent_at}})), /reply_window_closed/);
  }
  assert.doesNotThrow(() => prepareTextReply(input({incoming: {...incoming, sent_at: new Date(now - 86399999).toISOString()}})));
  for (const text of ['', '  ', 'x'.repeat(4097)]) assert.throws(() => prepareTextReply(input({text})), /invalid_text/);
});

test('transport stays off by default and invalid mapping never reaches network', async () => {
  let calls = 0;
  const config = {graphVersion: 'v25.0', credentials, fetchImpl: async () => { calls++; throw Error('unexpected'); }};
  await assert.rejects(cloudReplyTransport(config).send(input()), /sending_disabled/);
  await assert.rejects(cloudReplyTransport({...config, enabled: true, credentials: '[]'}).send(input()), /channel_not_configured/);
  await assert.rejects(cloudReplyTransport({...config, enabled: true, graphVersion: '../../attacker'}).send(input()), /transport_not_configured/);
  await assert.rejects(cloudReplyTransport({...config, enabled: true}).send(input({organizationId: other})), /reply_forbidden/);
  assert.equal(calls, 0);
});

test('Cloud API request uses fixed HTTPS destination and reports acceptance, not delivery', async () => {
  let request;
  const transport = cloudReplyTransport({enabled: true, graphVersion: 'v25.0', credentials, fetchImpl: async (url, options) => {
    request = {url, options}; return {ok: true, json: async () => ({messages: [{id: 'wamid.outgoing'}]})};
  }});
  assert.deepEqual(await transport.send(input()), {status: 'accepted', messageId: 'wamid.outgoing'});
  assert.equal(request.url, 'https://graph.facebook.com/v25.0/200/messages');
  assert.equal(request.options.headers.Authorization, `Bearer ${entry.access_token}`);
  assert.equal(request.options.redirect, 'error');
  assert.equal(JSON.parse(request.options.body).to, incoming.sender);
  assert.equal(JSON.parse(request.options.body).text.preview_url, false);
});

test('provider errors are redacted; uncertain sends are not retried', async () => {
  for (const [response, expected] of [
    [{ok: false, status: 401}, 'rejected'], [{ok: false, status: 500}, 'unknown'],
    [{ok: true, json: async () => ({messages: []})}, 'unknown'],
    [{ok: true, json: async () => { throw Error('private data'); }}, 'unknown'], [null, 'unknown'],
  ]) {
    let calls = 0;
    const transport = cloudReplyTransport({enabled: true, graphVersion: 'v25.0', credentials, fetchImpl: async () => {
      calls++; if (!response) throw Error('token and private data'); return response;
    }});
    const result = await transport.send(input());
    assert.equal(result.status, expected); assert.equal(calls, 1);
    assert.doesNotMatch(JSON.stringify(result), /private data|fixture-token/);
  }
});
