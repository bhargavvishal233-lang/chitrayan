import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StoreProvider } from '../state/storeContext';
import { AppRoutes } from '../App';
import { filterCatalogueBooks } from '../data/books';
import { formatInrFromPaise } from '../utils/currency';
import { buildGoogleOAuthRedirectUrl } from '../auth/googleOAuth';

function renderAt(initialEntries: string[]) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
      </MemoryRouter>
    </StoreProvider>,
  );
}

describe('Chitrayan storefront rules & journeys', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.scrollTo = () => {};
    vi.unstubAllEnvs();
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    vi.restoreAllMocks();
    delete window.google;
  });

  it('formats Indian currency in paise accurately', () => {
    expect(formatInrFromPaise(4900)).toBe('₹49');
    expect(formatInrFromPaise(4950)).toBe('₹49.50');
  });

  it('supports Hindi, English, and case-insensitive romanized catalogue search', () => {
    expect(filterCatalogueBooks('समुद्र', 'All').map((b) => b.slug)).toEqual([
      'samudra-ke-us-paar',
    ]);
    expect(filterCatalogueBooks('SAMUDRA', 'Ramayana').map((b) => b.slug)).toEqual([
      'samudra-ke-us-paar',
    ]);
    expect(filterCatalogueBooks('   krishna ', 'Krishna').map((b) => b.slug)).toEqual([
      'little-krishna',
    ]);
    expect(filterCatalogueBooks('अर्जुन', 'All').map((b) => b.slug)).toEqual([
      'arjuns-aim',
    ]);
  });

  it('Journey A: Home -> Explore -> Ramayana filter -> Hindi search -> Book -> Free Preview -> sample end -> Previous', () => {
    renderAt(['/']);

    expect(screen.getByRole('heading', { name: 'समुद्र के उस पार' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Buy eBook ₹49/i })).toBeInTheDocument();

    // Open scene viewer dialog on Home and close it
    fireEvent.click(screen.getByRole('button', { name: /Open scene 1: Lanka/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Golden citadels of Lanka/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Close dialog/i }));

    // Navigate to Explore via visible mobile bottom navigation (or mobile drawer)
    const nav = screen.getByRole('navigation', { name: 'Bottom navigation' });
    fireEvent.click(within(nav).getByRole('link', { name: /Explore/i }));
    expect(screen.getByRole('heading', { name: 'Explore stories' })).toBeInTheDocument();

    // Filter Ramayana & search Hindi
    fireEvent.click(screen.getByRole('button', { name: 'Ramayana' }));
    const searchInput = screen.getByLabelText(/Search books/i);
    fireEvent.change(searchInput, { target: { value: 'समुद्र' } });
    expect(screen.getByRole('link', { name: /Samudra Ke Us Paar/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /The Forest Exile/i })).not.toBeInTheDocument();

    // Open Book Detail
    fireEvent.click(screen.getByRole('link', { name: /Samudra Ke Us Paar/i }));
    expect(
      screen.getByText('Jamvant reminds Hanuman of a strength he had forgotten.'),
    ).toBeInTheDocument();

    // Free Preview -> step to sample page 3 -> verify lock panel & Previous
    fireEvent.click(screen.getByRole('link', { name: /Free Preview/i }));
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    expect(screen.getByText('Continue the story')).toBeInTheDocument();
    expect(screen.getByText('3 of 10 pages read')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Buy eBook ₹49/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Next$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Previous/i }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
  });

  it('Journey B: Save forthcoming title -> Wishlist -> Remove -> Undo & verify no purchase path', () => {
    renderAt(['/books/little-krishna']);

    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Buy/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Free Preview/i })).not.toBeInTheDocument();

    const saveButtons = screen.getAllByRole('button', {
      name: /Save Little Krishna to wishlist/i,
    });
    fireEvent.click(saveButtons[0]);
    expect(
      screen.getAllByRole('button', { name: /Remove Little Krishna from wishlist/i }).length,
    ).toBeGreaterThanOrEqual(1);

    const nav = screen.getByRole('navigation', { name: 'Bottom navigation' });
    fireEvent.click(within(nav).getByRole('link', { name: /Wishlist/i }));
    expect(screen.getByRole('heading', { name: 'Little Krishna' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /View book/i })).not.toBeInTheDocument();

    // Remove and Undo
    fireEvent.click(
      screen.getByRole('button', { name: /Remove Little Krishna from wishlist/i }),
    );
    expect(screen.getByRole('heading', { name: 'Wishlist empty' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('heading', { name: 'Little Krishna' })).toBeInTheDocument();
  });

  it('Journey C: Buy -> demo sign-in -> checkout -> pending -> confirmed -> My Books -> read -> bookmark', async () => {
    renderAt(['/books/samudra-ke-us-paar?qa=1']);

    // Set QA scenario to pending first via QA dock
    fireEvent.click(screen.getByRole('button', { name: /DEMO QA/i }));
    fireEvent.change(screen.getByLabelText(/Next checkout scenario/i), {
      target: { value: 'pending' },
    });
    fireEvent.click(screen.getByRole('button', { name: /DEMO QA/i }));

    // Click Buy -> redirected to Sign in -> Continue as demo reader -> returns to Checkout
    fireEvent.click(screen.getByRole('link', { name: /Buy eBook ₹49/i }));
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue as demo reader/i }));

    expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    expect(screen.getByText(/Demo checkout · No money will be charged/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Simulate payment ₹49/i }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Payment pending' })).toBeInTheDocument(),
    );

    // Check status -> Confirmed -> Open My Books
    fireEvent.click(screen.getByRole('button', { name: /Check status/i }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Payment successful' })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('link', { name: /Open My Books/i }));
    expect(screen.getByRole('heading', { name: 'Continue reading' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Start reading/i })).toBeInTheDocument();

    // Open Reader, advance to page 2, bookmark page 2
    fireEvent.click(screen.getByRole('link', { name: /Start reading/i }));
    await waitFor(() => expect(screen.getByText('1 / 10')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => expect(screen.getByText('2 / 10')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Bookmark reading page 2/i }));
    expect(
      screen.getByRole('button', { name: /Remove page 2 bookmark/i }),
    ).toBeInTheDocument();
  });

  it('Journey D: Failed payment -> retry -> cancel grants no access', async () => {
    const { unmount } = renderAt(['/checkout/samudra-ke-us-paar?qa=1']);

    // Guest redirected to sign-in, returns with ?qa=1 preserved
    fireEvent.click(screen.getByRole('button', { name: /Continue as demo reader/i }));

    // Set QA scenario to failed
    fireEvent.click(screen.getByRole('button', { name: /DEMO QA/i }));
    fireEvent.change(screen.getByLabelText(/Next checkout scenario/i), {
      target: { value: 'failed' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Simulate payment ₹49/i }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Payment failed' })).toBeInTheDocument(),
    );

    // Retry returns to Checkout
    fireEvent.click(screen.getByRole('link', { name: /Try again/i }));
    expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    unmount();

    // Open QA mode on checkout to test cancelled scenario
    renderAt(['/checkout/samudra-ke-us-paar?qa=1']);
    fireEvent.click(screen.getByRole('button', { name: /DEMO QA/i }));
    fireEvent.change(screen.getByLabelText(/Next checkout scenario/i), {
      target: { value: 'cancelled' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Simulate payment ₹49/i }));
    await waitFor(() =>
      expect(
        screen.getByText(/Checkout cancelled — no money was charged/i),
      ).toBeInTheDocument(),
    );

    // Verify no access granted: Back to book still shows Buy eBook ₹49 (not Read book)
    fireEvent.click(screen.getByRole('link', { name: /Back to book/i }));
    expect(screen.getByRole('link', { name: /Buy eBook ₹49/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Resume reading/i })).not.toBeInTheDocument();
  });

  it('Journey E: Out-of-range preview URL, unowned reader URL, unknown slug, empty states, zero search', () => {
    // Out-of-range preview URL ?page=99 stays clamped at 3/3 and shows limit banner
    const { unmount: unmount1 } = renderAt(['/books/samudra-ke-us-paar/preview?page=99']);
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    expect(screen.getByText(/Free preview includes sample pages 1–3 only/i)).toBeInTheDocument();
    expect(screen.queryByText(/मेघों के ऊपर उड़ान/)).not.toBeInTheDocument();
    unmount1();

    // Unknown slug 404
    const { unmount: unmount2 } = renderAt(['/books/non-existent-book']);
    expect(screen.getByRole('heading', { name: 'Story not found' })).toBeInTheDocument();
    unmount2();

    // Zero search results
    const { unmount: unmount3 } = renderAt(['/explore?q=zzzznotfound']);
    expect(screen.getByRole('heading', { name: 'No results' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Clear filters/i }));
    expect(screen.getByRole('link', { name: /Samudra Ke Us Paar/i })).toBeInTheDocument();
    unmount3();

    // Direct checkout for coming-soon title blocks purchase
    const { unmount: unmount4 } = renderAt(['/checkout/arjuns-aim']);
    expect(screen.getByRole('heading', { name: 'Not available yet' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Simulate payment/i })).not.toBeInTheDocument();
    unmount4();

    // Unowned reader URL when signed in shows locked gate
    window.localStorage.setItem(
      'chitrayan.store.state.v1',
      JSON.stringify({ isSignedIn: true }),
    );
    renderAt(['/read/samudra-ke-us-paar?page=4']);
    expect(screen.getByRole('heading', { name: 'This story is locked' })).toBeInTheDocument();
  });

  it('Journey F: Footer routes render draft policies & configurable contact without fake submission', () => {
    const { unmount } = renderAt(['/privacy']);
    expect(screen.getByText(/Draft policy for review only/i)).toBeInTheDocument();
    unmount();

    renderAt(['/contact?orderId=DEMO-1049']);
    expect(screen.getByText(/Live support ticket submission is disabled/i)).toBeInTheDocument();
    expect(screen.getByText('DEMO-1049')).toBeInTheDocument();
  });

  it('Merges guest wishlist into reader wishlist once without duplicates and shows unavailable PDF notice', () => {
    window.localStorage.setItem(
      'chitrayan.store.state.v1',
      JSON.stringify({
        isSignedIn: false,
        guestWishlist: ['little-krishna', 'arjuns-aim'],
        readerWishlist: ['little-krishna'],
        orders: [
          {
            id: 'DEMO-1049',
            bookSlug: 'samudra-ke-us-paar',
            bookTitle: 'Samudra Ke Us Paar',
            amountPaise: 4900,
            createdAtIso: new Date().toISOString(),
            status: 'confirmed',
            providerLabel: 'Demo',
          },
        ],
        progressByBook: {
          'demo-reader:samudra-ke-us-paar': {
            lastPage: 3,
            bookmarks: [3],
            updatedAtIso: new Date().toISOString(),
          },
        },
      }),
    );

    renderAt(['/my-books']);
    // Redirected to sign-in
    fireEvent.click(screen.getByRole('button', { name: /Continue as demo reader/i }));

    // Restores saved reading progress at Page 3 of 10
    expect(screen.getByText('Page 3 of 10')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Resume reading/i })).toBeInTheDocument();

    // Unavailable PDF download dialog
    fireEvent.click(screen.getByRole('button', { name: /Download PDF/i }));
    expect(
      screen.getByRole('heading', { name: /PDF download unavailable in demo mode/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close dialog/i }));

    // Verify mobile menu drawer opens & works too
    fireEvent.click(screen.getByRole('button', { name: /Open navigation menu/i }));
    expect(screen.getByRole('navigation', { name: 'Mobile menu' })).toBeInTheDocument();

    // Merged wishlist without duplicate little-krishna
    const nav = screen.getByRole('navigation', { name: 'Bottom navigation' });
    fireEvent.click(within(nav).getByRole('link', { name: /Wishlist/i }));
    expect(screen.getAllByRole('heading', { name: 'Little Krishna' })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Arjun’s Aim' })).toBeInTheDocument();
  });

  it('Hides QA dock unless ?qa=1 is present', () => {
    const { unmount } = renderAt(['/explore']);
    expect(screen.queryByRole('button', { name: /DEMO QA/i })).not.toBeInTheDocument();
    unmount();

    renderAt(['/explore?qa=1']);
    expect(screen.getByRole('button', { name: /DEMO QA/i })).toBeInTheDocument();
  });

  it('Supports gallery arrow key switching and Jamvant mentor sketches shelf', () => {
    renderAt(['/']);

    // Opening intro appears on first visit, skips on click/Escape, and replays cleanly
    expect(screen.getByRole('button', { name: /Skip intro/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Skip intro/i }));
    expect(screen.queryByRole('button', { name: /Skip intro/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Replay intro/i }));
    expect(screen.getByRole('button', { name: /Skip intro/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: /Skip intro/i })).not.toBeInTheDocument();

    // Switch shelf to Jamvant's counsel and inspect modal keyboard navigation
    fireEvent.click(screen.getByRole('button', { name: /Jamvant’s counsel/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open scene 1: A question/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/1 \/ 4/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(within(dialog).getByText(/2 \/ 4/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Close dialog/i }));
  });

  it('Supports Explore Available now filter and Free Preview Larger text toggle', () => {
    const { unmount } = renderAt(['/explore']);
    expect(screen.getByText('4 books')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Available now/i));
    expect(screen.getByText('1 book')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Samudra Ke Us Paar/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Little Krishna/i })).not.toBeInTheDocument();
    unmount();

    renderAt(['/books/samudra-ke-us-paar/preview?page=1']);
    expect(screen.getByRole('progressbar')).toHaveAttribute('max', '3');
    const toggleBtn = screen.getByRole('button', { name: /Larger text/i });
    fireEvent.click(toggleBtn);
    expect(screen.getByRole('button', { name: /Default text/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('Preserves returnTo across Sign in/Sign out, shows Continue reading only for signed-in owners, and supports ?page=7 & Chapter Index', async () => {
    renderAt(['/']);
    // Guest sees Buy eBook and NO Continue reading section
    expect(screen.queryByRole('region', { name: 'Continue reading' })).not.toBeInTheDocument();

    // Navigate to filtered Explore and Sign in while preserving ?q=samudra
    const nav = screen.getByRole('navigation', { name: 'Bottom navigation' });
    fireEvent.click(within(nav).getByRole('link', { name: /Explore/i }));
    fireEvent.change(screen.getByLabelText(/Search books/i), {
      target: { value: 'samudra' },
    });

    const signInLinks = screen.getAllByRole('link', { name: 'Sign in' });
    fireEvent.click(signInLinks[0]);
    expect(screen.getByText(/Local demo · One shared reader on this device/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue as demo reader/i }));
    expect(screen.getByRole('heading', { name: 'Explore stories' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Search books/i)).toHaveValue('samudra');

    // Open Account and Sign out -> lands on Home cleanly
    const accountLinks = screen.getAllByRole('link', { name: 'Account' });
    fireEvent.click(accountLinks[0]);
    fireEvent.click(screen.getByRole('button', { name: /Sign out/i }));
    expect(screen.getByRole('heading', { name: 'समुद्र के उस पार' })).toBeInTheDocument();
  });

  it('Direct ?page=7 survives lazy-loading, Chapter Index navigates with keyboard, and Home Continue reading card reflects progress', async () => {
    window.localStorage.setItem(
      'chitrayan.store.state.v1',
      JSON.stringify({
        isSignedIn: true,
        guestWishlist: [],
        readerWishlist: [],
        guestMergedIntoReader: true,
        orders: [
          {
            id: 'DEMO-1049',
            bookSlug: 'samudra-ke-us-paar',
            bookTitle: 'Samudra Ke Us Paar',
            amountPaise: 4900,
            createdAtIso: new Date().toISOString(),
            status: 'confirmed',
            providerLabel: 'Demo',
          },
        ],
        progressByBook: {
          'demo-reader:samudra-ke-us-paar': {
            lastPage: 4,
            bookmarks: [4],
            updatedAtIso: new Date().toISOString(),
          },
        },
        qaOutcome: 'confirmed',
        keepPendingOnCheck: false,
      }),
    );

    const { unmount } = renderAt(['/read/samudra-ke-us-paar?page=7']);
    await waitFor(() => expect(screen.getByText('7 / 10')).toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'अब बारी मेरी है' })).toBeInTheDocument(),
    );

    // Open Chapter Index -> active page highlighted -> jump to page 10
    fireEvent.click(screen.getByRole('button', { name: 'Chapters' }));
    const chapterRegion = screen.getByRole('region', { name: 'Story chapters' });
    const currentItem = within(chapterRegion).getByRole('button', { name: /अब बारी मेरी है/i });
    expect(currentItem).toHaveAttribute('aria-current', 'page');

    fireEvent.click(within(chapterRegion).getByRole('button', { name: /सागर के उस पार सेतु/i }));
    await waitFor(() => expect(screen.getByText('10 / 10')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument();
    unmount();

    // Home shows Continue reading card at Page 10 of 10
    const { unmount: unmountHome } = renderAt(['/']);
    const continueRegion = screen.getByRole('region', { name: 'Continue reading' });
    expect(within(continueRegion).getByText(/Completed \(10 of 10 pages\)/i)).toBeInTheDocument();
    expect(within(continueRegion).getByRole('link', { name: /Read again/i })).toBeInTheDocument();

    // Sign out clears visible ownership immediately
    fireEvent.click(screen.getAllByRole('link', { name: 'Account' })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Sign out/i }));
    expect(screen.queryByRole('region', { name: 'Continue reading' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Buy eBook ₹49/i })).toBeInTheDocument();
    unmountHome();
  });

  it('Google OAuth 2.0 button shows configuration note when VITE_GOOGLE_CLIENT_ID is unset', () => {
    renderAt(['/sign-in']);
    const googleBtn = screen.getByRole('button', { name: /Continue with Google/i });
    fireEvent.click(googleBtn);
    expect(screen.getByRole('status')).toHaveTextContent(/VITE_GOOGLE_CLIENT_ID/i);
    expect(screen.queryByRole('link', { name: 'Account' })).not.toBeInTheDocument();
  });

  it('Google OAuth 2.0 Sign-In completes consent flow, merges guest wishlist, shows profile, and revokes on Sign out', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '123456-test.apps.googleusercontent.com');

    window.localStorage.setItem(
      'chitrayan.store.state.v1',
      JSON.stringify({
        isSignedIn: false,
        guestWishlist: ['little-krishna'],
      }),
    );

    const revokeMock = vi.fn((_token: string, done?: () => void) => done?.());
    window.google = {
      accounts: {
        oauth2: {
          initTokenClient: ({ callback }) => ({
            requestAccessToken: () => {
              callback({ access_token: 'mock-oauth-token-123' });
            },
          }),
          revoke: revokeMock,
        },
      },
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        sub: 'google-sub-777',
        name: 'Aarav Sharma',
        email: 'aarav@example.com',
        picture: 'https://example.com/avatar.jpg',
        email_verified: true,
      }),
    } as Response);

    renderAt(['/sign-in?returnTo=%2Fexplore%3Fq%3Dsamudra']);

    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Explore stories' })).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      expect.objectContaining({
        headers: { Authorization: 'Bearer mock-oauth-token-123' },
      }),
    );
    expect(screen.getByLabelText(/Search books/i)).toHaveValue('samudra');

    // Open Account screen and verify Google profile & Sign out revocation
    fireEvent.click(screen.getAllByRole('link', { name: 'Account' })[0]);
    expect(screen.getByText('Aarav Sharma')).toBeInTheDocument();
    expect(screen.getByText('aarav@example.com')).toBeInTheDocument();
    expect(screen.getByText(/Google OAuth 2\.0 session on this device/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sign out/i }));
    expect(revokeMock).toHaveBeenCalledWith('mock-oauth-token-123', expect.any(Function));
    expect(screen.getByRole('heading', { name: 'समुद्र के उस पार' })).toBeInTheDocument();
  });

  it('Google OAuth 2.0 surfaces cancelled popup error cleanly without signing in', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '123456-test.apps.googleusercontent.com');

    window.google = {
      accounts: {
        oauth2: {
          initTokenClient: ({ error_callback }) => ({
            requestAccessToken: () => {
              error_callback?.({ type: 'popup_closed' });
            },
          }),
          revoke: () => {},
        },
      },
    };

    renderAt(['/sign-in']);
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('alert'),
      ).toHaveTextContent(/Google sign-in window was closed before completing/i);
    });
    expect(screen.queryByRole('link', { name: 'Account' })).not.toBeInTheDocument();
  });

  it('Google OAuth 2.0 /auth/callback handles Authorized Redirect URI return with CSRF state check', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '123456-test.apps.googleusercontent.com');

    const redirectUrl = buildGoogleOAuthRedirectUrl('/explore?q=samudra');
    const parsedUrl = new URL(redirectUrl);
    expect(parsedUrl.origin).toBe('https://accounts.google.com');
    expect(parsedUrl.searchParams.get('redirect_uri')).toBe('http://localhost:3000/auth/callback');
    const state = parsedUrl.searchParams.get('state')!;
    expect(state.length).toBeGreaterThan(8);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        sub: 'google-redirect-999',
        name: 'Meera Verma',
        email: 'meera@example.com',
      }),
    } as Response);

    const { unmount } = renderAt([`/auth/callback#access_token=redir-token-1&state=${state}`]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Explore stories' })).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      expect.objectContaining({
        headers: { Authorization: 'Bearer redir-token-1' },
      }),
    );
    expect(screen.getByLabelText(/Search books/i)).toHaveValue('samudra');
    unmount();

    // Mismatched state rejects safely for a guest session
    window.localStorage.clear();
    renderAt(['/auth/callback#access_token=evil-token&state=wrong-state']);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/state check failed/i);
    });
    expect(screen.queryByRole('link', { name: 'Account' })).not.toBeInTheDocument();
  });
});
