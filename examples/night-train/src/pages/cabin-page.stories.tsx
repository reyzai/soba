import type { Meta, StoryObj } from '@storybook/react-vite';

import { CabinPage } from './cabin-page.tsx';

const meta = { component: CabinPage, title: 'Book/Cabin' } satisfies Meta<typeof CabinPage>;

type Story = StoryObj<typeof meta>;

export const NothingChosen: Story = { args: { initialBerth: null } };

export const BerthChosen: Story = { args: { initialBerth: '32' } };

export default meta;
