import { loadAccessPolicy } from '../accessControl.js';
import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  isFullAdminRole,
  jsonNoStore,
  requireAdminUser,
} from '../firebaseAdmin.js';

function resolveDateRange(reqUrl: URL): {
  rangeKey: string;
  startMs: number;
  endMs: number;
  startIso: string;
  endIso: string;
} {
  const now = new Date();
  const endMs = now.getTime();
  const rawRange = (reqUrl.searchParams.get('range') || '30d').trim().toLowerCase();

  if (rawRange === 'today') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    return {
      rangeKey: 'today',
      startMs: start.getTime(),
      endMs,
      startIso: start.toISOString(),
      endIso: now.toISOString(),
    };
  }
  if (rawRange === '7d') {
    const s = new Date(endMs - 7 * 86400_000);
    return { rangeKey: '7d', startMs: s.getTime(), endMs, startIso: s.toISOString(), endIso: now.toISOString() };
  }
  if (rawRange === '90d') {
    const s = new Date(endMs - 90 * 86400_000);
    return { rangeKey: '90d', startMs: s.getTime(), endMs, startIso: s.toISOString(), endIso: now.toISOString() };
  }
  if (rawRange === 'all') {
    return { rangeKey: 'all', startMs: 0, endMs, startIso: '1970-01-01T00:00:00.000Z', endIso: now.toISOString() };
  }
  if (rawRange === 'custom') {
    const fromParam = reqUrl.searchParams.get('from') || '';
    const toParam = reqUrl.searchParams.get('to') || '';
    const parsedFrom = Date.parse(fromParam);
    const parsedTo = Date.parse(toParam);
    const sMs = Number.isFinite(parsedFrom) ? parsedFrom : endMs - 30 * 86400_000;
    const eMs = Number.isFinite(parsedTo) ? parsedTo + 86399_999 : endMs;
    return {
      rangeKey: 'custom',
      startMs: Math.min(sMs, eMs),
      endMs: Math.max(sMs, eMs),
      startIso: new Date(Math.min(sMs, eMs)).toISOString(),
      endIso: new Date(Math.max(sMs, eMs)).toISOString(),
    };
  }

  const s = new Date(endMs - 30 * 86400_000);
  return { rangeKey: '30d', startMs: s.getTime(), endMs, startIso: s.toISOString(), endIso: now.toISOString() };
}

async function safeCount(
  queryOrCol: { count?: () => { get: () => Promise<{ data: () => { count: number } }> }; get: () => Promise<{ size: number }> },
): Promise<number> {
  if (typeof queryOrCol.count === 'function') {
    try {
      const snap = await queryOrCol.count().get();
      return Number(snap.data()?.count || 0);
    } catch {
      // Fallback for mocked/in-memory stores without .count()
    }
  }
  const snap = await queryOrCol.get();
  return Number(snap.size || 0);
}

export async function GET(request: Request): Promise<Response> {
  if (!hasFirebaseServerConfig()) {
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }

  let admin;
  try {
    admin = getFirebaseAdmin();
  } catch (err) {
    console.error('[api/admin/overview] firebase init error', err);
    return jsonNoStore({ ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Backend not configured.' }, 503);
  }

  const authRes = await requireAdminUser(request, admin, 'staff');
  if ('response' in authRes) return authRes.response;

  const { uid, role } = authRes.ctx;
  const fullAdmin = isFullAdminRole(role);
  const limited = await enforceRateLimit(admin.db, `admin:overview:${uid}`, 45, 60);
  if (limited) return limited;

  const reqUrl = new URL(request.url, 'http://localhost');
  const range = resolveDateRange(reqUrl);
  const { db } = admin;

  const [
    booksSnap,
    ordersSnap,
    usersSnap,
    eventsSnap,
    logsSnap,
    progressSnap,
    bookmarksSnap,
    wishlistCount,
    totalUsersCount,
    analyticsDailySnap,
    policy,
  ] = await Promise.all([
    db.collection('books').get(),
    db.collection('orders').orderBy('createdAt', 'desc').limit(250).get(),
    db.collection('users').limit(150).get(),
    db.collection('paymentEvents').orderBy('createdAt', 'desc').limit(25).get(),
    db.collection('auditLogs').orderBy('createdAt', 'desc').limit(25).get(),
    db.collectionGroup('readingProgress').get(),
    db.collectionGroup('bookmarks').get(),
    safeCount(db.collectionGroup('wishlist')).catch(() => 0),
    safeCount(db.collection('users')).catch(() => 0),
    db.collection('analyticsDaily').orderBy('dayKey', 'desc').limit(90).get().catch(() => ({ docs: [] })),
    loadAccessPolicy(db),
  ]);

  const books = booksSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<Record<string, unknown>>;
  const allOrders = ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<Record<string, unknown>>;
  const allUsers = usersSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<Record<string, unknown>>;
  const recentEvents = fullAdmin ? eventsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
  const auditLogs = fullAdmin ? logsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];

  const chaptersByBook: Record<
    string,
    { previewPages: Array<Record<string, unknown>>; protectedPages: Array<Record<string, unknown>> }
  > = {};

  await Promise.all(
    books.map(async (b) => {
      const bookId = String(b.id);
      const [prevSnap, protSnap] = await Promise.all([
        db.collection('books').doc(bookId).collection('previewPages').orderBy('pageNumber', 'asc').get(),
        db.collection('protectedBooks').doc(bookId).collection('pages').orderBy('pageNumber', 'asc').get(),
      ]);
      chaptersByBook[bookId] = {
        previewPages: prevSnap.docs.map((docSnap) => ({ pageId: docSnap.id, ...docSnap.data() })),
        protectedPages: protSnap.docs.map((docSnap) => ({ pageId: docSnap.id, ...docSnap.data() })),
      };
    }),
  );

  // Filter orders within requested range for period KPIs & charts
  const nowUtc = new Date();
  const todayKey = nowUtc.toISOString().slice(0, 10);
  const monthPrefix = nowUtc.toISOString().slice(0, 7);

  let paidOrdersCount = 0;
  let pendingOrdersCount = 0;
  let failedOrdersCount = 0;
  let refundedOrdersCount = 0;
  let disputedOrdersCount = 0;
  let grossRevenuePaise = 0;
  let refundedAmountPaise = 0;
  let todayRevenuePaise = 0;
  let monthlyRevenuePaise = 0;

  const dailyBuckets = new Map<string, { day: string; salesCount: number; revenuePaise: number }>();
  const monthlyBuckets = new Map<string, { month: string; salesCount: number; revenuePaise: number }>();
  const salesByBook = new Map<string, { bookId: string; title: string; ordersCount: number; revenuePaise: number }>();

  for (const o of allOrders) {
    const createdStr = String(o.createdAt || '');
    const createdMs = Date.parse(createdStr);
    const inRange = !Number.isFinite(createdMs) || (createdMs >= range.startMs && createdMs <= range.endMs);
    const day = createdStr.slice(0, 10) || todayKey;
    const month = createdStr.slice(0, 7) || monthPrefix;
    const amt = Number(o.amountPaise || 0);
    const status = String(o.status || '');
    const bid = String(o.bookSlug || o.bookId || '');
    const bTitle = String(o.bookTitle || bid || 'Untitled');

    if (status === 'paid') {
      if (day === todayKey) todayRevenuePaise += amt;
      if (month === monthPrefix) monthlyRevenuePaise += amt;
    }

    if (!inRange) continue;

    switch (status) {
      case 'paid': {
        paidOrdersCount += 1;
        grossRevenuePaise += amt;
        const dbk = dailyBuckets.get(day) ?? { day, salesCount: 0, revenuePaise: 0 };
        dbk.salesCount += 1;
        dbk.revenuePaise += amt;
        dailyBuckets.set(day, dbk);

        const mbk = monthlyBuckets.get(month) ?? { month, salesCount: 0, revenuePaise: 0 };
        mbk.salesCount += 1;
        mbk.revenuePaise += amt;
        monthlyBuckets.set(month, mbk);

        if (bid) {
          const sb = salesByBook.get(bid) ?? { bookId: bid, title: bTitle, ordersCount: 0, revenuePaise: 0 };
          sb.ordersCount += 1;
          sb.revenuePaise += amt;
          salesByBook.set(bid, sb);
        }
        break;
      }
      case 'pending':
        pendingOrdersCount += 1;
        break;
      case 'failed':
        failedOrdersCount += 1;
        break;
      case 'refunded':
        refundedOrdersCount += 1;
        refundedAmountPaise += amt;
        break;
      case 'disputed':
        disputedOrdersCount += 1;
        refundedAmountPaise += amt;
        break;
      default:
        break;
    }
  }

  // Reader growth series & returning readers (real user createdAt + activity dates)
  const readerGrowthMap = new Map<string, number>();
  let newRegistrationsCount = 0;
  const multiDayReaderUids = new Set<string>();
  const thirtyDaysAgoIso = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);

  for (const u of allUsers) {
    const uidKey = String(u.uid || u.id || '');
    const createdStr = String(u.createdAt || '');
    const day = createdStr.slice(0, 10);
    if (Number(u.activeDaysCount || 0) > 1) {
      multiDayReaderUids.add(uidKey);
    } else if (day && typeof u.lastActiveDay === 'string' && u.lastActiveDay && u.lastActiveDay !== day) {
      multiDayReaderUids.add(uidKey);
    }
    if (!day) continue;
    const ms = Date.parse(day);
    if (Number.isFinite(ms) && ms >= range.startMs && ms <= range.endMs) {
      readerGrowthMap.set(day, (readerGrowthMap.get(day) ?? 0) + 1);
      newRegistrationsCount += 1;
    }
  }

  // Aggregate real reading analytics across users/{uid}/readingProgress & bookmarks
  const progressByBookStats: Record<
    string,
    {
      activeReaders: number;
      totalPageSum: number;
      totalDurationSeconds: number;
      durationReadersCount: number;
      completedCount: number;
      bookmarkCount: number;
      maxPagesList: number[];
    }
  > = {};
  const uniqueActiveReaderUids = new Set<string>();
  const dailyActiveReaderUids = new Set<string>();
  const monthlyActiveReaderUids = new Set<string>();
  let totalProgressRows = 0;
  let totalCompletedRows = 0;
  let globalDurationSecondsSum = 0;
  let globalDurationRowsCount = 0;

  for (const docSnap of progressSnap.docs) {
    const d = docSnap.data();
    const bid = String(d.bookSlug || d.bookId || docSnap.id);
    const parentUserUid = docSnap.ref?.parent?.parent?.id || '';
    if (parentUserUid) {
      uniqueActiveReaderUids.add(parentUserUid);
      const readDay =
        typeof d.lastReadDate === 'string' && d.lastReadDate
          ? d.lastReadDate
          : String(d.updatedAt || '').slice(0, 10);
      if (readDay === todayKey) dailyActiveReaderUids.add(parentUserUid);
      if (readDay && readDay >= thirtyDaysAgoIso) monthlyActiveReaderUids.add(parentUserUid);
      if (Number(d.sessionsCount || 0) > 1) {
        multiDayReaderUids.add(parentUserUid);
      }
    }
    totalProgressRows += 1;

    const stat = progressByBookStats[bid] ?? {
      activeReaders: 0,
      totalPageSum: 0,
      totalDurationSeconds: 0,
      durationReadersCount: 0,
      completedCount: 0,
      bookmarkCount: 0,
      maxPagesList: [],
    };
    stat.activeReaders += 1;
    const lastPage = Number(d.lastPage || 1);
    const maxReached = Math.max(lastPage, Number(d.maxPageReached || lastPage));
    stat.totalPageSum += lastPage;
    stat.maxPagesList.push(maxReached);

    const rSec = Number(d.readingSeconds || 0);
    if (Number.isFinite(rSec) && rSec > 0) {
      stat.totalDurationSeconds += rSec;
      stat.durationReadersCount += 1;
      globalDurationSecondsSum += rSec;
      globalDurationRowsCount += 1;
    }

    if (d.completedAt || lastPage >= Number(d.totalPages || 27)) {
      stat.completedCount += 1;
      totalCompletedRows += 1;
    }
    progressByBookStats[bid] = stat;
  }

  for (const docSnap of bookmarksSnap.docs) {
    const d = docSnap.data();
    const bid = String(d.bookSlug || d.bookId || '');
    if (!bid) continue;
    const stat = progressByBookStats[bid] ?? {
      activeReaders: 0,
      totalPageSum: 0,
      totalDurationSeconds: 0,
      durationReadersCount: 0,
      completedCount: 0,
      bookmarkCount: 0,
      maxPagesList: [],
    };
    stat.bookmarkCount += 1;
    progressByBookStats[bid] = stat;
  }

  // Aggregate real funnel & per-book view metrics from analyticsDaily
  const funnelTotals = {
    bookViews: 0,
    previewStarts: 0,
    previewCompletes: 0,
    wishlistAdds: 0,
    checkoutStarts: 0,
    purchases: 0,
    completedReaders: totalCompletedRows,
    guestRegistrations: 0,
  };
  const perBookFunnel: Record<string, { bookViews: number; previewStarts: number; wishlistAdds: number }> = {};

  for (const dDoc of analyticsDailySnap.docs) {
    const dData = dDoc.data() as Record<string, unknown>;
    const dayKey = String(dData.dayKey || dDoc.id);
    const dayMs = Date.parse(dayKey);
    if (Number.isFinite(dayMs) && (dayMs < range.startMs - 86400_000 || dayMs > range.endMs)) {
      continue;
    }
    const counts = (dData.counts as Record<string, number>) ?? {};
    funnelTotals.bookViews += Number(counts.book_view || 0);
    funnelTotals.previewStarts += Number(counts.preview_start || 0);
    funnelTotals.previewCompletes += Number(counts.preview_complete || 0);
    funnelTotals.wishlistAdds += Number(counts.wishlist_add || 0);
    funnelTotals.checkoutStarts += Number(counts.checkout_start || 0);
    funnelTotals.purchases += Number(counts.purchase_success || 0);
    funnelTotals.guestRegistrations += Number(counts.guest_registration || 0);

    const byBook = (dData.byBook as Record<string, Record<string, number>>) ?? {};
    for (const [bSlug, bCounts] of Object.entries(byBook)) {
      const acc = perBookFunnel[bSlug] ?? { bookViews: 0, previewStarts: 0, wishlistAdds: 0 };
      acc.bookViews += Number(bCounts.book_view || 0);
      acc.previewStarts += Number(bCounts.preview_start || 0);
      acc.wishlistAdds += Number(bCounts.wishlist_add || 0);
      perBookFunnel[bSlug] = acc;
    }
  }

  const booksMetaBySlug = new Map(books.map((b) => [String(b.slug || b.id), b]));

  const readingAnalytics = books
    .map((b) => {
      const bid = String(b.slug || b.id);
      const s = progressByBookStats[bid] ?? {
        activeReaders: 0,
        totalPageSum: 0,
        totalDurationSeconds: 0,
        durationReadersCount: 0,
        completedCount: 0,
        bookmarkCount: 0,
        maxPagesList: [],
      };
      const bookTotalPages = Math.max(1, Number(b.totalPages || 27));
      const fStats = perBookFunnel[bid] ?? { bookViews: 0, previewStarts: 0, wishlistAdds: 0 };

      const pageDropOff = Array.from({ length: bookTotalPages }, (_, idx) => {
        const pageNumber = idx + 1;
        const readersReached = s.maxPagesList.filter((m) => m >= pageNumber).length;
        const retentionPct = s.activeReaders > 0 ? Math.round((readersReached / s.activeReaders) * 100) : 0;
        return {
          pageNumber,
          readersReached,
          retentionPct,
        };
      });

      return {
        bookId: bid,
        title: String(b.title || bid),
        uniqueReaders: s.activeReaders,
        activeReaders: s.activeReaders,
        averagePage: s.activeReaders > 0 ? Number((s.totalPageSum / s.activeReaders).toFixed(1)) : 0,
        avgDurationSeconds:
          s.durationReadersCount > 0 ? Math.round(s.totalDurationSeconds / s.durationReadersCount) : 0,
        completedCount: s.completedCount,
        completionRatePct: s.activeReaders > 0 ? Math.round((s.completedCount / s.activeReaders) * 100) : 0,
        bookmarkCount: s.bookmarkCount,
        bookViews: fStats.bookViews,
        previewStarts: fStats.previewStarts,
        popularityScore: s.activeReaders * 5 + fStats.previewStarts * 2 + fStats.bookViews,
        pageDropOff,
      };
    })
    .sort((a, b) => b.popularityScore - a.popularityScore);

  const avgReadingDurationSeconds =
    globalDurationRowsCount > 0 ? Math.round(globalDurationSecondsSum / globalDurationRowsCount) : 0;

  const previewBaseline = funnelTotals.previewStarts || funnelTotals.bookViews;
  const convertedCount =
    funnelTotals.guestRegistrations > 0 ? funnelTotals.guestRegistrations : newRegistrationsCount;
  const guestToRegistrationRatePct =
    previewBaseline > 0 ? Math.min(100, Math.round((convertedCount / previewBaseline) * 100)) : 0;

  // Weekly grouping from daily buckets
  const weeklyBuckets = new Map<string, { week: string; salesCount: number; revenuePaise: number }>();
  for (const dbk of dailyBuckets.values()) {
    const dt = new Date(`${dbk.day}T00:00:00Z`);
    const weekStart = new Date(dt.getTime() - dt.getUTCDay() * 86400_000).toISOString().slice(0, 10);
    const cur = weeklyBuckets.get(weekStart) ?? { week: weekStart, salesCount: 0, revenuePaise: 0 };
    cur.salesCount += dbk.salesCount;
    cur.revenuePaise += dbk.revenuePaise;
    weeklyBuckets.set(weekStart, cur);
  }

  const publishedBooksCount = books.filter((b) => b.published === true).length;
  const readingCompletionRatePct =
    totalProgressRows > 0 ? Math.round((totalCompletedRows / totalProgressRows) * 100) : 0;

  const recentUsers = fullAdmin
    ? [...allUsers]
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 8)
    : [];

  return jsonNoStore(
    {
      ok: true,
      viewerRole: role,
      freeLaunchMode: policy.freeLaunchMode,
      range,
      stats: {
        booksCount: books.length,
        publishedBooksCount,
        usersCount: Math.max(totalUsersCount, allUsers.length),
        newRegistrationsCount,
        dailyActiveReaders: dailyActiveReaderUids.size,
        monthlyActiveReaders: monthlyActiveReaderUids.size,
        returningReadersCount: multiDayReaderUids.size,
        avgReadingDurationSeconds,
        guestToRegistrationRatePct,
        guestRegistrationsCount: funnelTotals.guestRegistrations,
        ordersCount: allOrders.length,
        paidOrdersCount,
        pendingOrdersCount,
        failedOrdersCount,
        refundedOrdersCount,
        disputedOrdersCount,
        grossRevenuePaise,
        refundedAmountPaise,
        netRevenuePaise: Math.max(0, grossRevenuePaise - refundedAmountPaise),
        todayRevenuePaise,
        monthlyRevenuePaise,
        activeReadersCount: uniqueActiveReaderUids.size,
        totalWishlists: wishlistCount,
        readingCompletionRatePct,
        totalBookmarksSaved: bookmarksSnap.size,
      },
      popularStories: readingAnalytics.slice(0, 6).map((r) => ({
        bookId: r.bookId,
        title: booksMetaBySlug.get(r.bookId)?.title ? String(booksMetaBySlug.get(r.bookId)!.title) : r.title,
        uniqueReaders: r.uniqueReaders,
        completionRatePct: r.completionRatePct,
        avgDurationSeconds: r.avgDurationSeconds,
        bookViews: r.bookViews,
      })),
      charts: {
        dailySales: Array.from(dailyBuckets.values()).sort((a, b) => a.day.localeCompare(b.day)),
        weeklySales: Array.from(weeklyBuckets.values()).sort((a, b) => a.week.localeCompare(b.week)),
        monthlyRevenue: Array.from(monthlyBuckets.values()).sort((a, b) => a.month.localeCompare(b.month)),
        readerGrowth: Array.from(readerGrowthMap.entries())
          .map(([day, count]) => ({ day, count }))
          .sort((a, b) => a.day.localeCompare(b.day)),
        bestSellingBooks: Array.from(salesByBook.values()).sort((a, b) => b.revenuePaise - a.revenuePaise),
        funnel: funnelTotals,
      },
      books,
      chaptersByBook,
      users: fullAdmin ? allUsers : [],
      recentUsers,
      orders: fullAdmin ? allOrders : [],
      readingAnalytics,
      recentEvents,
      auditLogs,
    },
    200,
  );
}
