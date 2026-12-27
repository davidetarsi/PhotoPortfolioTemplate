import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { texts } from '../../../../config/texts.config.js';
import { routes } from '../../App.jsx';
import { fakeWorker, installDialogPolyfill, makeQueryClient, Providers } from '../../test-utils.jsx';

vi.mock('../../lib/custom-dashboard.js', () => {
  const area = (id, label) => ({
    id,
    label,
    sections: [{ path: `/${id}`, label, icon: 'M4 6h16' }],
    routes: [{ path: id, element: null }],
    previewPath: `/${id}`,
  });
  return { customDashboard: { default: { mainLabel: 'Photos', areas: [area('recipes', 'Recipes')] } } };
});

const t = texts.admin.site;
beforeAll(installDialogPolyfill);
afterEach(() => vi.unstubAllGlobals());

function renderLinks(links) {
  let draft = {
    site: { name: 'Davide', bio: '', hero: null, links, texts: {} },
    albums: [],
    hasDraft: false,
  };
  const fetchMock = fakeWorker({
    'GET /api/admin/draft': () => draft,
    'GET /api/admin/draft/status': { hasDraft: false, publishing: false, changes: [] },
    'PUT /api/admin/draft/site': init => {
      draft = { ...draft, site: JSON.parse(init.body) };
      return { ok: true };
    },
  });
  render(
    <Providers client={makeQueryClient()}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/site'] })} />
    </Providers>,
  );
  return () =>
    fetchMock.mock.calls
      .filter(([url, init]) => String(url).endsWith('/draft/site') && init?.method === 'PUT')
      .map(([, init]) => JSON.parse(init.body).links)
      .at(-1);
}
const openLink = async name => {
  fireEvent.click(await screen.findByRole('button', { name }));
  return screen.findByRole('dialog', { name: t.editLink });
};
const choice = (sheet, name) => within(sheet).getByRole('radio', { name });
const done = sheet => fireEvent.click(within(sheet).getByRole('button', { name: t.done }));

describe('where a link shows, on a site with more areas', () => {
  it('says it beside every link', async () => {
    renderLinks([
      { url: 'https://instagram.com/d', area: 'main' },
      { url: 'https://github.com/d', area: 'recipes' },
      { url: 'mailto:d@example.com' },
    ]);
    expect((await screen.findByRole('button', { name: /^Instagram/ })).textContent).toContain('Photos');
    expect(screen.getByRole('button', { name: /^GitHub/ }).textContent).toContain('Recipes');
    expect(screen.getByRole('button', { name: /^Email/ }).textContent).toContain(t.linkAreaBoth);
  });

  it('starts everywhere, saves the area chosen and keeps it when the name changes', async () => {
    const saved = renderLinks([{ url: 'https://github.com/d' }]);
    let sheet = await openLink(/^GitHub/);
    expect(choice(sheet, t.linkAreaBoth).checked).toBe(true);
    fireEvent.click(choice(sheet, 'Recipes'));
    done(sheet);
    await waitFor(() => expect(saved()).toEqual([{ url: 'https://github.com/d', area: 'recipes' }]));

    sheet = await openLink(/^GitHub/);
    expect(choice(sheet, 'Recipes').checked).toBe(true);
    fireEvent.change(within(sheet).getByLabelText(t.linkLabelLabel), { target: { value: 'Code' } });
    done(sheet);
    await waitFor(() =>
      expect(saved()).toEqual([{ url: 'https://github.com/d', label: 'Code', area: 'recipes' }]),
    );
  });

  it('shows in the preview the page the link is on', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    renderLinks([{ url: 'https://github.com/d', area: 'recipes' }]);
    const page = () => screen.getByTitle(t.previewTitle).getAttribute('src');
    const sheet = await openLink(/^GitHub/);
    expect(page()).toBe('/recipes?preview=1');
    fireEvent.click(choice(sheet, 'Photos'));
    done(sheet);
    await waitFor(() => expect(page()).toBe('/?preview=1'));
  });

  it('goes back to everywhere, leaving no area behind', async () => {
    const saved = renderLinks([{ url: 'https://github.com/d', area: 'main' }]);
    const sheet = await openLink(/^GitHub/);
    fireEvent.click(choice(sheet, t.linkAreaBoth));
    done(sheet);
    await waitFor(() => expect(saved()).toEqual([{ url: 'https://github.com/d' }]));
  });

  it('keeps the area of a part the site no longer has until another is chosen', async () => {
    const saved = renderLinks([{ url: 'https://github.com/d', area: 'gone' }]);
    const sheet = await openLink(/^GitHub/);
    expect(
      within(sheet)
        .getAllByRole('radio')
        .some(radio => radio.checked),
    ).toBe(false);
    fireEvent.click(choice(sheet, 'Photos'));
    done(sheet);
    await waitFor(() => expect(saved()).toEqual([{ url: 'https://github.com/d', area: 'main' }]));
  });
});
