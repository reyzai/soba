import type { Meta, StoryObj } from '@storybook/react-vite';

import { GoodMorningPage } from './good-morning-page.tsx';
import { WakeUpPage } from './wake-up-page.tsx';

const meta = { title: 'On board/Wake-up call' } satisfies Meta;

type Story = StoryObj<typeof meta>;

export const ChooseTheTime: Story = { render: () => <WakeUpPage /> };

export const GoodMorning: Story = { render: () => <GoodMorningPage /> };

export default meta;
