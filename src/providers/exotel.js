// Exotel (Indian provider) — not built yet.
// Exotel can't speak free text from an API call the way Twilio can. A call is
// connected to a "flow" (app) set up in Exotel's dashboard, and the flow's
// Greeting applet can fetch the words from a URL. So the real version needs:
//   1. An Exotel account with a DLT-registered ExoPhone (EXOTEL_CALLER_ID).
//   2. A flow whose Greeting reads text from this server (EXOTEL_APP_ID).
//   3. POST https://<api_key>:<api_token>@<subdomain>/v1/Accounts/<sid>/Calls/connect
//      with From=<customer>, CallerId=<ExoPhone>, Url=http://my.exotel.com/<sid>/exoml/start_voice/<app_id>
// Until then this stub refuses clearly, so nothing is half-sent.
export class ExotelProvider {
  constructor() {
    this.name = 'exotel';
  }

  async placeCall() {
    throw new Error(
      'Exotel calling is not built yet. It needs an Exotel account, a DLT-registered ExoPhone and a voice flow. Use YAAD_PROVIDER=twilio or mock for now.',
    );
  }

  async getStatus() {
    return { status: 'failed', detail: 'Exotel not built yet' };
  }
}
