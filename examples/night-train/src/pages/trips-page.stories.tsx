import type { Meta, StoryObj } from '@storybook/react-vite';

import { NoTripsPage } from './no-trips-page.tsx';
import { TripsPage } from './trips-page.tsx';

const meta = { title: 'Travel/Trips' } satisfies Meta;

type Story = StoryObj<typeof meta>;

export const Several: Story = { render: () => <TripsPage /> };

export const NoneYet: Story = { render: () => <NoTripsPage /> };

export default meta;
