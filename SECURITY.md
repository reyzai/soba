# Security

## Report a vulnerability

Do not open a public issue. Press [Report a vulnerability](https://github.com/reyzai/soba/security/advisories/new) in the
Security tab of this repository. Only the people who maintain Soba can read your report.

Tell us:

- what an attacker can do
- the version of Soba, and the part: the Mac app, the server, a command or the bridge
- the steps to repeat it

We answer in the report, and work on the fix there with you. We publish the advisory together with the fix, with your name
if you want it.

## Supported versions

Only the newest release gets fixes. The Mac app offers its update by itself.

## What helps to judge a report

- A page in a frame is untrusted. It must not reach the board, the server or the Mac.
- Two servers in the Mac app must share nothing.
- A board in the Mac app can install and remove the plugin of Soba in an agent, but only after a real press of the person,
  and only the plugin of the app itself. A change without a press, from a frame or with other content is a vulnerability.
  The app cannot see what the press was on. A server that uses a press on something else can so install or remove this one
  plugin, and that alone is no vulnerability. Each server that the person added can read which agents have it.
- A page in the Mac app can open the menu of the servers, a web link or a mail link only after such a press too. One of
  these without a press is a vulnerability, but not while VoiceOver or Switch Control runs, because these tools can press
  without an event.
- The code of a story runs in the browser of each person who opens it. So a team publishes only stories of people that it
  trusts, and that alone is no vulnerability.
- One server is for people who trust each other. Everybody who can sign in to it, and each of its service tokens, can reach
  all its projects. The check of the repository prevents a publish to the wrong project by mistake, and is no border between
  teams. Teams that do not trust each other need two servers.
