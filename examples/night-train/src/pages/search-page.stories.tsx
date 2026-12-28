import type { Meta, StoryObj } from '@storybook/react-vite';

import { ConnectionLostPage } from './connection-lost-page.tsx';
import { SearchLoadingPage } from './search-loading-page.tsx';
import { SearchNoTrainPage } from './search-no-train-page.tsx';
import { SearchResultsPage } from './search-results-page.tsx';
import { SearchStartPage } from './search-start-page.tsx';

const meta = { title: 'Book/Search' } satisfies Meta;

type Story = StoryObj<typeof meta>;

export const Start: Story = { render: () => <SearchStartPage /> };

export const Results: Story = { render: () => <SearchResultsPage /> };

export const NoTrainThisDay: Story = { render: () => <SearchNoTrainPage /> };

export const Loading: Story = { render: () => <SearchLoadingPage /> };

export const ConnectionLost: Story = { render: () => <ConnectionLostPage /> };

export default meta;
