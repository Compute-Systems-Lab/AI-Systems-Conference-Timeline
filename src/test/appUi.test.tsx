import fs from 'node:fs';
import path from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';

const mdPath = path.resolve(process.cwd(), 'ConferenceTimeline.md');
const realMarkdown = fs.readFileSync(mdPath, 'utf-8');

describe('AI Systems Conference Timeline UI', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders alternating timeline cards, month groups, and TODAY marker', () => {
    render(<App initialMarkdown={realMarkdown} />);

    expect(screen.getByText('AI Systems Conference Timeline')).toBeInTheDocument();
    expect(screen.getByTestId('today-marker')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'December 2026' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'January 2027' })).toBeInTheDocument();

    const articles = screen.getAllByRole('article');
    expect(articles.length).toBeGreaterThanOrEqual(30);
    expect(articles[0]).toHaveAttribute('data-side', 'left');
    expect(articles[1]).toHaveAttribute('data-side', 'right');
  });

  it('filters by search, rank, and research area', async () => {
    const user = userEvent.setup();
    render(<App initialMarkdown={realMarkdown} />);

    await user.click(screen.getByRole('button', { name: 'A*' }));
    await user.click(screen.getByRole('button', { name: 'LLM Serving' }));

    const articles = screen.getAllByRole('article');
    expect(articles.length).toBeGreaterThan(0);
    expect(articles.length).toBeLessThan(35);
    expect(screen.getByText(/^ACL$/)).toBeInTheDocument();
  });

  it('toggles between Timeline View and Table View and opens Guidelines modal', async () => {
    const user = userEvent.setup();
    render(<App initialMarkdown={realMarkdown} />);

    await user.click(screen.getByRole('button', { name: /Table/i }));
    expect(screen.getByRole('table')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Timeline/i }));
    const icmlCard = screen
      .getAllByRole('article')
      .find((el) => within(el).queryByText(/^ICML$/));
    expect(icmlCard).toBeDefined();

    await user.click(within(icmlCard!).getByRole('button', { name: /Guidelines/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/ICML 2027 — Submission Guidelines/)).toBeInTheDocument();
    expect(within(dialog).getByText(/8 pages main text/)).toBeInTheDocument();
  });

  it('persists bookmarks and theme mode in localStorage', async () => {
    const user = userEvent.setup();
    render(<App initialMarkdown={realMarkdown} />);

    const middlewareButtons = screen.getAllByRole('button', {
      name: 'Bookmark Middleware',
    });
    await user.click(middlewareButtons[0]);
    expect(JSON.parse(localStorage.getItem('conf-timeline-bookmarks')!)).toContain(
      'middleware',
    );

    const themeButtons = screen.getAllByRole('button', {
      name: /Switch to dark mode/i,
    });
    await user.click(themeButtons[0]);
    expect(localStorage.getItem('conf-timeline-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('supports uploading custom Markdown via modal', async () => {
    const user = userEvent.setup();
    render(<App initialMarkdown={realMarkdown} />);

    await user.click(screen.getByRole('button', { name: /Upload \.md/i }));
    const editor = screen.getByLabelText('Markdown source editor');
    await user.clear(editor);
    await user.type(
      editor,
      '# 6/2027\n| Conference | Rank | Research Topics | Paper (GMT+7) |\n|---|---|---|---|\n| **TinyConf** | A | AI Agents | 15/06/2027 |',
    );

    await user.click(screen.getByRole('button', { name: /Apply Markdown \(1\)/i }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('TinyConf')).toBeInTheDocument();
  });
});
