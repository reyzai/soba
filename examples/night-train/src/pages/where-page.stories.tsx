import type { Meta, StoryObj } from '@storybook/react-vite';

import { WhereLatePage } from './where-late-page.tsx';
import { WherePage } from './where-page.tsx';

const meta = { title: 'On board/Where we are' } satisfies Meta;

type Story = StoryObj<typeof meta>;

export const OnTime: Story = { render: () => <WherePage /> };

export const RunningLate: Story = { render: () => <WhereLatePage /> };

export default meta;
