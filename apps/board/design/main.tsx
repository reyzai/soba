import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// A prototype of the mentions in comments. The address names the state, such as `/design.html?state=working`. Without
// one it works from the "@" to the answer of the agent. The data is invented, and no agent runs.
import type { Team } from '#src/team.ts';

import { agentRuns } from '#src/agent-runs.ts';
import { Board } from '#src/board.tsx';
import { requestIcons } from '#src/find-page-icon.ts';
import { watchFolders } from '#src/folder-stories.ts';
import { hasMentionOf } from '#src/mention.ts';
import { connectPages } from '#src/page-messages.ts';
import { toStateHref } from '#src/place-href.ts';
import { ProjectsProvider } from '#src/projects-provider.tsx';
import { room } from '#src/room.ts';
import { RunRequestEvent } from '#src/run-control.ts';
import { team } from '#src/team.ts';

import { DraftServer } from './draft-server.ts';
import { DraftSocket } from './draft-socket.ts';
import { showSheet } from './native-sheet.ts';
import { ADA, LONG_NAMES, MANY_PEOPLE, MEMBERS, NAMESAKES } from './people.ts';
import { BOARDS, PROJECTS } from './projects.ts';
import { RUNS_BY_STATE } from './runs.ts';
import { listThreads, SCREEN } from './threads.ts';

const scene = new URLSearchParams(location.search);
const state = scene.get('state') ?? '';
const appearance = scene.get('look');

const TEAMS = new Map<string, Partial<Team>>([
  ['alone', { agents: [], members: [ADA] }],
  ['answered', { unreadThreadIds: new Set([1]) }],
  ['asking', { unreadThreadIds: new Set([1]) }],
  ['browser', { agents: null }],
  ['browser-agent', { agents: null }],
  ['long-names', { members: LONG_NAMES }],
  ['many-people', { members: MANY_PEOPLE }],
  ['same-name', { members: NAMESAKES }],
]);

const HAS_MENTIONS = new Set(['', 'marks', 'narrow', 'work']);

const threads = listThreads(state);

const mentions = threads.filter(({ comments }) =>
  comments.some((comment) => hasMentionOf(comment, ADA.id)),
);

team.update({
  agents: ['Udon', 'Claude Code', 'Codex'],
  members: MEMBERS,
  unreadThreadIds: new Set(HAS_MENTIONS.has(state) ? mentions.map(({ id }) => id) : []),
  ...TEAMS.get(state),
});

if (appearance !== null) {
  document.documentElement.dataset['appearance'] = appearance;
}

agentRuns.update(RUNS_BY_STATE.get(state) ?? []);

const server = new DraftServer(threads);
const sendRequest = globalThis.fetch;

globalThis.fetch = async (input, init): Promise<Response> => {
  const path = input instanceof Request ? input.url : String(input);

  if (path === '/api/projects') {
    return Response.json({ projects: PROJECTS, serverName: 'Lumen' });
  }

  if (path === '/api/boards') {
    return Response.json({ boards: BOARDS });
  }

  return path.includes('/threads')
    ? server.answer(path, await new Request(new URL(path, location.origin), init).text())
    : sendRequest(input, init);
};

globalThis.WebSocket = new Proxy(WebSocket, {
  construct: (): DraftSocket => new DraftSocket(server),
});

globalThis.addEventListener(RunRequestEvent.TYPE, (event) => {
  if (event instanceof RunRequestEvent) {
    server.agents.takeRequest(event.request);
  }
});

// Nothing here is worth a question before the page goes.
globalThis.addEventListener('beforeunload', (event) => {
  event.stopImmediatePropagation();
});

globalThis.addEventListener('open-agent-access', () => {
  showSheet('sheet-access');
});

// The Mac app sets the command, and answers which agents have Soba.
document.documentElement.dataset['agentServerCommand'] = 'npx -y @reyzai/soba mcp';

globalThis.addEventListener('get-agents', ({ detail: takeAnswer }) => {
  takeAnswer({ claudeCode: 'installed', codex: 'installed', hasNode: true });
});

location.hash ||= toStateHref(SCREEN, 'Empty form');

requestIcons(PROJECTS);
connectPages();
room.join('branch:main');

const root = document.querySelector('#root');
const [openProject] = PROJECTS;

if (root !== null && openProject !== undefined) {
  createRoot(root).render(
    <StrictMode>
      <ProjectsProvider
        boards={BOARDS}
        list={{ projects: [...PROJECTS], serverName: 'Lumen' }}
        openBoard="branch:main"
        openProject={openProject}
        serverAddress="https://design.lumen.example"
      >
        <Board boards={BOARDS} openBoard="branch:main" watchStories={watchFolders} />
      </ProjectsProvider>
    </StrictMode>,
  );
}
