import {
  enforceRateLimit,
  getFirebaseAdmin,
  hasFirebaseServerConfig,
  jsonNoStore,
  requireAdminUser,
} from '../_lib/firebaseAdmin.js';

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

  const authRes = await requireAdminUser(request, admin);
  if ('response' in authRes) return authRes.response;

  const { uid } = authRes.ctx;
  const limited = await enforceRateLimit(admin.db, `admin:overview:${uid}`, 30, 60);
  if (limited) return limited;

  const { db } = admin;
  const [booksSnap, ordersSnap, usersSnap, eventsSnap, logsSnap, progressSnap, bookmarksSnap] =
    await Promise.all([
      db.collection('books').get(),
      db.collection('orders').orderBy('createdAt', 'desc').limit(100).get(),
      db.collection('users').limit(100).get(),
      db.collection('paymentEvents').orderBy('createdAt', 'desc').limit(25).get(),
      db.collection('auditLogs').orderBy('createdAt', 'desc').limit(25).get(),
      db.collectionGroup('readingProgress').get(),
      db.collectionGroup('bookmarks').get(),
    ]);

  const books = booksSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const orders = ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<
    Record<string, unknown>
  >;
  const users = usersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const recentEvents = eventsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const auditLogs = logsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  // Load chapter lists per book cleanly for the admin chapters/preview tab
  const chaptersByBook: Record<
    string,
    { previewPages: Array<Record<string, unknown>>; protectedPages: Array<Record<string, unknown>> }
  > = {};

  await Promise.all(
    books.map(async (b) => {
      const bookId = String(b.id);
      const [prevSnap, protSnap] = await Promise.all([
        db.collection('books').doc(bookId).collection('previewPages').orderBy('pageNumber', 'asc').get(),
        db
          .collection('protectedBooks')
          .doc(bookId)
          .collection('pages')
          .orderBy('pageNumber', 'asc')
          .get(),
      ]);
      chaptersByBook[bookId] = {
        previewPages: prevSnap.docs.map((docSnap) => ({ pageId: docSnap.id, ...docSnap.data() })),
        protectedPages: protSnap.docs.map((docSnap) => ({ pageId: docSnap.id, ...docSnap.data() })),
      };
    }),
  );

  let paidOrdersCount = 0;
  let pendingOrdersCount = 0;
  let failedOrdersCount = 0;
  let refundedOrdersCount = 0;
  let disputedOrdersCount = 0;
  let grossRevenuePaise = 0;
  let refundedAmountPaise = 0;

  for (const o of orders) {
    const amt = Number(o.amountPaise || 0);
    switch (o.status) {
      case 'paid':
        paidOrdersCount += 1;
        grossRevenuePaise += amt;
        break;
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

  // Aggregate reading analytics across users/{uid}/readingProgress & bookmarks
  const progressByBookStats: Record<
    string,
    { activeReaders: number; totalPageSum: number; completedCount: number; bookmarkCount: number }
  > = {};

  for (const docSnap of progressSnap.docs) {
    const d = docSnap.data();
    const bid = String(d.bookId || docSnap.id);
    const stat = progressByBookStats[bid] ?? {
      activeReaders: 0,
      totalPageSum: 0,
      completedCount: 0,
      bookmarkCount: 0,
    };
    stat.activeReaders += 1;
    stat.totalPageSum += Number(d.lastPage || 1);
    if (d.completedAt || Number(d.lastPage || 0) >= Number(d.totalPages || 10)) {
      stat.completedCount += 1;
    }
    progressByBookStats[bid] = stat;
  }

  for (const docSnap of bookmarksSnap.docs) {
    const d = docSnap.data();
    const bid = String(d.bookId || '');
    if (!bid) continue;
    const stat = progressByBookStats[bid] ?? {
      activeReaders: 0,
      totalPageSum: 0,
      completedCount: 0,
      bookmarkCount: 0,
    };
    stat.bookmarkCount += 1;
    progressByBookStats[bid] = stat;
  }

  const readingAnalytics = Object.entries(progressByBookStats).map(([bookId, s]) => ({
    bookId,
    activeReaders: s.activeReaders,
    averagePage: s.activeReaders > 0 ? Number((s.totalPageSum / s.activeReaders).toFixed(1)) : 0,
    completedCount: s.completedCount,
    bookmarkCount: s.bookmarkCount,
  }));

  return jsonNoStore(
    {
      ok: true,
      stats: {
        booksCount: books.length,
        usersCount: users.length,
        ordersCount: orders.length,
        paidOrdersCount,
        pendingOrdersCount,
        failedOrdersCount,
        refundedOrdersCount,
        disputedOrdersCount,
        grossRevenuePaise,
        refundedAmountPaise,
        netRevenuePaise: Math.max(0, grossRevenuePaise - refundedAmountPaise),
        totalBookmarksSaved: bookmarksSnap.size,
      },
      books,
      chaptersByBook,
      users,
      orders,
      readingAnalytics,
      recentEvents,
      auditLogs,
    },
    200,
  );
}
