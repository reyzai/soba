import { useBoard } from './board-context.ts';
import { listUnopenedBranches } from './unopened-branches.ts';
import { useMyPersonId } from './use-my-person-id.ts';

export function useUnopenedBranches(): ReadonlySet<string> {
  const { name: openBoard, openedBoards, projectBoards } = useBoard();
  const myId = useMyPersonId();

  return listUnopenedBranches(projectBoards.boards, { myId, openBoard, openedBoards });
}
