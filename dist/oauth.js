import { flowToken, readFlow, safeReturnPath } from "./session.js";
const openid = () => import("openid-client");
let discovered = null;
function discover(s) {
    const key = `${s.issuer}|${s.clientId}`;
    if (discovered?.key !== key) {
        const config = openid()
            .then((client) => client.discovery(new URL(s.issuer), s.clientId, s.clientSecret, undefined, s.plainHttpIssuer ? { execute: [client.allowInsecureRequests] } : undefined))
            .catch((e) => {
            discovered = null;
            throw e;
        });
        discovered = { key, config };
    }
    return discovered.config;
}
export async function beginSignIn(s, returnTo, now = Date.now()) {
    const client = await openid();
    const verifier = client.randomPKCECodeVerifier();
    const flow = { state: client.randomState(), nonce: client.randomNonce(), verifier, returnTo: safeReturnPath(returnTo) };
    const url = client.buildAuthorizationUrl(await discover(s), {
        redirect_uri: s.redirectUri,
        scope: "openid email",
        state: flow.state,
        nonce: flow.nonce,
        code_challenge: await client.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
    });
    return { location: url.href, flowCookie: flowToken(flow, s.sessionSecret, now) };
}
export async function finishSignIn(s, search, flowCookie, now = Date.now()) {
    const flow = readFlow(flowCookie, s.sessionSecret, now);
    if (!flow)
        return { failure: "the sign-in expired or did not start here" };
    try {
        const client = await openid();
        const config = await discover(s);
        const tokens = await client.authorizationCodeGrant(config, new URL(`${s.callbackPath}${search}`, s.origin), {
            pkceCodeVerifier: flow.verifier,
            expectedState: flow.state,
            expectedNonce: flow.nonce,
            idTokenExpected: true,
        });
        const idToken = tokens.claims();
        const profile = typeof idToken?.email === "string" ? idToken : await client.fetchUserInfo(config, tokens.access_token, idToken?.sub ?? client.skipSubjectCheck);
        const email = typeof profile.email === "string" ? profile.email.trim().toLowerCase() : "";
        if (!email)
            return { failure: "the provider did not release an email address" };
        if (profile.email_verified === false)
            return { failure: "the email address is not verified" };
        return { email, returnTo: flow.returnTo };
    }
    catch (e) {
        return { failure: e.message };
    }
}
//# sourceMappingURL=oauth.js.map