import type { Meta, StoryObj } from '@storybook/react-vite';

import { TicketPage } from './ticket-page.tsx';

const meta = { component: TicketPage, title: 'Travel/Ticket' } satisfies Meta<typeof TicketPage>;

type Story = StoryObj<typeof meta>;

export const Tomorrow: Story = { args: { moment: 'tomorrow' } };

export const BoardingNow: Story = { args: { moment: 'boarding' } };

export const DelayedBy40Minutes: Story = { args: { moment: 'delayed' } };

export const Arrived: Story = { args: { moment: 'arrived' } };

export default meta;
