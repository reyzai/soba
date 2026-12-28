import type { MenuRenderFn } from '@lexical/react/LexicalTypeaheadMenuPlugin';
import type { ComponentProps } from 'react';

import type { MentionOption } from './mention-options.ts';

import { MentionList } from './mention-list.tsx';

type ListContent = Pick<
  ComponentProps<typeof MentionList>,
  'field' | 'hiddenPeopleCount' | 'options' | 'query'
>;

// The plugin of Lexical gives the chosen row and the two answers to it.
export function createListRenderer(content: ListContent): MenuRenderFn<MentionOption> {
  return function MentionMenu(
    _anchor,
    { selectedIndex, selectOptionAndCleanUp, setHighlightedIndex },
  ) {
    return (
      <MentionList
        field={content.field}
        hiddenPeopleCount={content.hiddenPeopleCount}
        options={content.options}
        query={content.query}
        selectedIndex={selectedIndex}
        onHover={setHighlightedIndex}
        onPick={selectOptionAndCleanUp}
      />
    );
  };
}
