import type { Meta, StoryObj } from '@storybook/react-vite';

import {
  NICE,
  NICE_STOPS,
  STOCKHOLM,
  STOCKHOLM_STOPS,
  VENICE,
  VENICE_STOPS,
} from '#src/journeys.ts';

import { RoutePage } from './route-page.tsx';

const meta = { component: RoutePage, title: 'Book/Route' } satisfies Meta<typeof RoutePage>;

type Story = StoryObj<typeof meta>;

export const BerthsFree: Story = { args: { journey: VENICE, stops: VENICE_STOPS } };

export const LastBerths: Story = { args: { journey: STOCKHOLM, stops: STOCKHOLM_STOPS } };

export const SoldOut: Story = { args: { journey: { ...NICE, freeBerths: 0 }, stops: NICE_STOPS } };

export default meta;
