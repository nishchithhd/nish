/* The relay's own settings, in one place. These are public: a Firebase web
   config is not a secret, and the Firestore rules decide what it may touch. */
window.NWH_RELAY = {
    projectId: "nwh-relay",
    apiKey: "AIzaSyBzFzsDH0mesgsGGxOIZY2AQTXxb7ns8xg",
    /* how often the page asks Firestore for a reply, in milliseconds */
    pollMs: 1200,
    /* how long the thread waits before it says the relay is offline, in milliseconds */
    giveUpMs: 75000,
    /* the ping endpoint. Empty means the feature is off and the relay's
       standing check is the only thing that answers. */
    pingUrl: "https://script.google.com/macros/s/AKfycbzBBbBZKklgjtUVB-bSuvd6lFb26bpYbyG7fNLp9DNt4SHjFhAmWJnabPwaEcD_XCet/exec"
};
