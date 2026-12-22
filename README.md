# NWH ping

The hub page posts `{t: thread, m: messageId}` here right after it stores a
message. This script sends one email with the subject tag `[NWH-PING]` to
nishchithh.d@gmail.com. A Gmail wake subscription on that inbox wakes the relay
in about six seconds, and the relay answers in Firestore where the page is
already listening.

Nothing of what was typed goes through the mail. Thread and message id only.

## Deploy (owner: nishchithh@gmail.com)

1. Deploy > New deployment > gear > Web app.
2. Description: `nwh ping`. Execute as: **Me**. Who has access: **Anyone**.
3. Deploy, then Authorize access and Allow (grants the script permission to
   send email as this account).
4. Copy the `/exec` URL into `pingUrl` in `relay-config.js`.

## Limits

MailApp sends 100 recipients a day on a consumer account. One email per message
he writes. The script stops at 20 pings a minute if something floods it.
