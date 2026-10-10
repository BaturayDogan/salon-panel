import {handlers} from "@/server/whatsapp/ingress";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {return handlers().GET(request);}
export async function POST(request: Request) {return handlers().POST(request);}
