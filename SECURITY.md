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
- A board can start an agent of the person only after a real press, and only one of the three agents. The text of the comment is
  fixed at the press. The app chooses the program and its options, and asks the person before the first run in a folder. A page or a
  server that reaches a repository that the person did not allow, starts a run without a press, or changes what the
  agent may use is a vulnerability.
- A page can still name these, and that alone is no vulnerability:
  - The project, by an ID and a name. The app uses only the folder that the person allowed for this ID on this server, and asks for a
    new ID. The name stands in the question, short and on one line.
  - The board, and so the worktree of that project. It must have the branch of the board. The address of the window is no check of
    the name, because a page can change it.
  - The number of the thread, its place and its comments. The agent gets the last two as data, and its answer goes only to this server.
- The app cannot see what the press was on, so a hostile server can use a press for a run with a text of its own. That is why the
  app says to allow only a server that the person trusts.
- The commands of such a run cannot write the Git repository and cannot reach the hosts of its remotes. A way around that with the
  MCP servers off is a vulnerability. These are none:
  - The agent reads each file that the person can read.
  - An MCP server that the person turned on works outside of these limits, and so does a hook in the settings of the agent.
  - The agent can leave a Git repository inside of the folder, which an editor opens by itself. The app warns of it after the run. A
    run that leaves one with no warning is a vulnerability.
  - With Internet on, a command can send text of the project out. The limits know a host by its name, so its bare IP address can
    stay open.
- The comments of other people reach the agent as a file of data. An agent can still follow a text in it, so the limits above must
  hold for each text.
- A page in the Mac app can open the menu of the servers, a web link or a mail link only after such a press too. One of
  these without a press is a vulnerability, but not while VoiceOver or Switch Control runs, because these tools can press
  without an event.
- The code of a story runs in the browser of each person who opens it. So a team publishes only stories of people that it
  trusts, and that alone is no vulnerability.
- One server is for people who trust each other. Everybody who can sign in to it, and each of its service tokens, can reach
  all its projects. The check of the repository prevents a publish to the wrong project by mistake, and is no border between
  teams. Teams that do not trust each other need two servers.
