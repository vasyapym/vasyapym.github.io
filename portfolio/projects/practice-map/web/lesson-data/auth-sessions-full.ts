import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"On Monday a committee member resigns as secretary of the choir. On Tuesday the rehearsal app greets them by name, refuses to let them book the hall, and still has permission to put rehearsals on their personal calendar. All three decisions may be correct. The interesting question is who made each one, and when they last checked."},
    ],
  },
  {
    heading: "Three questions at the door",
    blocks: [
      {"kind":"p","text":"The app has good reason to believe the visitor is the person who signed in yesterday. Establishing which account is behind a visit is **authentication**, often shortened to *authn*."},
      {"kind":"p","text":"Can that account book the hall? That’s **authorization**, or *authz*. The app looks up the choir’s current officers. The successor has already updated the list, with a speed that is faintly hurtful."},
      {"kind":"p","text":"Writing to a personal calendar is also a question of authorization, but the choir doesn’t get a vote. The rehearsal app was given access through the calendar provider. Resigning from the committee did nothing to withdraw that permission."},
      {"kind":"p","text":"Notice how little a more thorough identity check would help here. A former secretary could turn up with a passport and two witnesses and still have no business booking the hall."},
    ],
  },
  {
    heading: "How a website remembers a visitor",
    blocks: [
      {"kind":"p","text":"Suppose the rehearsal app runs on a web server. After sign-in, the server creates a record saying, in effect, “This visit belongs to account 42.” It gives the visit a long, unpredictable identifier and sends it to the browser in a cookie. The browser automatically sends the cookie back on matching requests. The server looks up the record. That arrangement is a **session**."},
      {"kind":"p","text":"The cookie can hold nothing more illuminating than a random string and still be worth stealing. For ordinary visits, presenting it is enough to be treated as the signed-in account. The server should issue a fresh session identifier at login, use HTTPS, and set the cookie’s `Secure` and `HttpOnly` flags. Because browsers can send cookies even on requests triggered by another site, the app also needs protection against unwanted actions made through that browser. An appropriate `SameSite` setting helps."},
      {"kind":"p","text":"Now consider what goes in the server’s record. If it says “account 42,” the app can check the current officers list whenever someone books the hall. If it says “account 42, secretary” and the app trusts that until logout, the former secretary may enjoy an unexpectedly long term of office."},
      {"kind":"p","text":"That little design decision will come back when we get to tokens."},
    ],
  },
  {
    heading: "What happens behind the sign-in button",
    blocks: [
      {"kind":"p","text":"The app offers to sign the visitor in through the calendar provider. Two closely related standards are at work."},
      {"kind":"p","text":"**OAuth 2.0** lets an app obtain limited access to a service. The rehearsal app can ask for permission to write calendar events without ever learning the calendar password. The kinds of access it requests are called *scopes*."},
      {"kind":"p","text":"**OpenID Connect**, or **OIDC**, adds a standard way for the provider to tell the app who signed in. The app asks for this by including the `openid` scope. It can ask for calendar access separately, perhaps when the user first clicks “Add rehearsals to my calendar.” Signing in needn’t come with a small land grab."},
      {"kind":"p","text":"Here’s how the *authorization-code flow* works in our server-side app, with a safeguard called **PKCE** (pronounced “pixy”)."},
      {"kind":"p","text":"Before sending the browser to the provider, the app generates a fresh random secret called a *verifier*. It keeps the verifier and sends a fingerprint of it, the *challenge*, with the request. The standard method for making that fingerprint is called `S256`."},
      {"kind":"p","text":"At the provider, the user signs in if necessary and may be asked to approve access. The provider sends the browser back to the app’s registered return address carrying a short-lived, single-use *code*. The provider should match that address exactly against the registered one for this web app. Otherwise, a perfectly successful sign-in could end with the delivery going to the wrong building."},
      {"kind":"p","text":"The app’s server now contacts the provider directly. It presents the code and the original verifier, and authenticates itself as a client using its own credentials. The provider checks that the verifier produces the challenge recorded for that code. Someone who picked up just the code on its journey through the browser can’t cash it in."},
      {"kind":"p","text":"That’s PKCE’s particular job. The app also needs to tie the browser’s return to the sign-in attempt it started. A common way is to send a fresh, unpredictable `state` value and check it on return against the one saved for that browser’s attempt."},
    ],
  },
  {
    heading: "Two tokens arrive. Mind the addresses.",
    blocks: [
      {"kind":"p","text":"On a successful OIDC exchange, the app receives an **ID token** meant for the app, and an **access token** meant for a service. In our calendar example, the app presents the access token to the calendar API, the interface programs use to work with calendars."},
      {"kind":"p","text":"The ID token is a **JWT**, short for JSON Web Token. A typical signed JWT contains readable statements called *claims*, plus a signature. The signature lets a recipient check who issued those statements and whether they’ve been altered. It does nothing to make them private."},
      {"kind":"p","text":"The app uses an OIDC library to validate the ID token. Among other checks, the library must verify the signature with keys trusted for the expected issuer, check that issuer, confirm the app is an intended audience, check expiry, and verify the sign-in’s `nonce` if one was sent. A nonce is a fresh value that ties the ID token to the request."},
      {"kind":"p","text":"For identifying a returning account, the useful pair is the issuer and its subject identifier, `iss` and `sub`. An email address can change hands."},
      {"kind":"p","text":"Having established who signed in, the app can now start the ordinary cookie session we met earlier. It can keep the calendar tokens on the server. The browser gets to spend the afternoon displaying a seating plan without carrying the keys to the calendar."},
      {"kind":"p","text":"An access token might also be a JWT. Or it might be an opaque string whose meaning the calendar service looks up. **JWT describes a format; access token describes a job.** A calendar API shouldn’t accept an ID token as permission to edit events just because it recognizes the signature."},
    ],
  },
  {
    heading: "Why the token is ticking",
    blocks: [
      {"kind":"p","text":"Suppose the calendar API can validate a signed access token locally, without asking the provider about it on every request. That’s convenient. It also means the API might hear nothing when permission is withdrawn."},
      {"kind":"p","text":"The signature will still be good. It certifies what the issuer said *then*."},
      {"kind":"p","text":"An expiry time, `exp` in a JWT, puts a limit on how long the API can keep accepting that old statement. If the service needs a quicker stop, it needs fresher information, perhaps a live token-status check. This is the secretary problem again. A database session can remember a stale fact just as faithfully as a signed token can."},
      {"kind":"p","text":"Short-lived access tokens pose a domestic problem: nobody wants to get out of bed to approve tomorrow’s calendar update. So the provider may also issue a **refresh token**. The app takes it back to the provider for a new access token. That gives the provider a chance to say no."},
      {"kind":"p","text":"With **refresh-token rotation**, each successful refresh brings a replacement refresh token, and the old one becomes invalid. The provider remembers the relationship. If two parties have copies and both try to use them, reuse of an invalidated token can expose the duplication. The provider may revoke the active replacement too. It generally can’t tell which party was the thief. Even two honest app workers refreshing at once can cause trouble, so the app should coordinate them."},
    ],
  },
  {
    heading: "What exactly does logout end?",
    blocks: [
      {"kind":"p","text":"Signing out of the rehearsal app should invalidate its server session and clear the cookie. The provider may still have its own sign-in session. The app may still have a calendar grant. Even after revocation, an issued access token may keep working until expiry."},
      {"kind":"p","text":"So give “Disconnect calendar” a job of its own: stop scheduled work, revoke the relevant credentials at the provider where supported, and remove the app’s stored copies. For a real deployment, my security baseline here is RFC 9700, published in January 2025. I couldn’t verify later changes through December 2026; check the provider’s current documentation for exactly what revocation and logout reach."},
      {"kind":"p","text":"And if the committee wants to know whether the former secretary can still book the hall, there’s a wonderfully cheap way to find out. Ask what the app checks when **Book** is pressed."},
    ],
  },
];;
