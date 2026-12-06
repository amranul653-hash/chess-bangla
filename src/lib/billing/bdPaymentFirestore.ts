import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/client';
import {
  BD_MERCHANT_WALLET,
  buildPaymentRequestId,
  computeSubscriptionExpiryMs,
  mergeRedeemedCoupons,
  validateBdPaymentSubmission,
  type BdPaymentMethod,
  type BillingInterval,
  type PaidPlanTier,
  type PaymentRequestDoc,
  type UserSubscriptionDoc,
} from './bdPaymentHelpers';

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return 0;
    }
  }
  return 0;
}

export async function submitBdPaymentRequest(input: {
  method: BdPaymentMethod;
  planTier: PaidPlanTier;
  interval: BillingInterval;
  senderNumber: string;
  trxId: string;
  couponCode?: string | null;
  redeemedCoupons?: readonly string[] | null;
}): Promise<PaymentRequestDoc> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    throw new Error('auth_required');
  }

  const check = validateBdPaymentSubmission(input);
  if (
    !check.valid ||
    !check.normalizedSenderNumber ||
    !check.normalizedTrxId ||
    !check.amountBdt ||
    !check.originalAmountBdt
  ) {
    throw new Error(check.errorEn || 'Invalid payment input');
  }

  const requestId = buildPaymentRequestId(fbUser.uid);
  const path = `payment_requests/${requestId}`;
  const docPayload: PaymentRequestDoc = {
    id: requestId,
    uid: fbUser.uid,
    userName: (fbUser.displayName ?? '').trim().slice(0, 80) || 'Chess Player',
    userEmail: (fbUser.email ?? '').trim().slice(0, 160),
    planTier: input.planTier,
    interval: input.interval,
    amountBdt: check.amountBdt,
    originalAmountBdt: check.originalAmountBdt,
    couponUsed: check.couponUsed ?? '',
    method: input.method,
    merchantNumber: BD_MERCHANT_WALLET.number,
    senderNumber: check.normalizedSenderNumber,
    trxId: check.normalizedTrxId,
    status: 'pending',
    adminNote: '',
    reviewedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'payment_requests', requestId), docPayload);
    return docPayload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeMyPaymentRequests(
  uid: string,
  onUpdate: (items: PaymentRequestDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'payment_requests'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as PaymentRequestDoc)
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onUpdate(items);
    },
    (err) => {
      if (onError) onError(err);
      try {
        handleFirestoreError(err, OperationType.LIST, 'payment_requests');
      } catch {
        // Error already structured & logged
      }
    }
  );
}

export function subscribeAllPaymentRequestsForAdmin(
  onUpdate: (items: PaymentRequestDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'payment_requests'),
    (snap) => {
      const priority = { pending: 0, approved: 1, rejected: 2 } as const;
      const items = snap.docs
        .map((d) => d.data() as PaymentRequestDoc)
        .sort((a, b) => {
          const pDiff = (priority[a.status] ?? 9) - (priority[b.status] ?? 9);
          if (pDiff !== 0) return pDiff;
          return toMillis(b.createdAt) - toMillis(a.createdAt);
        });
      onUpdate(items);
    },
    (err) => {
      if (onError) onError(err);
      try {
        handleFirestoreError(err, OperationType.LIST, 'payment_requests');
      } catch {
        // Error already structured & logged
      }
    }
  );
}

export async function approveBdPaymentRequest(
  req: PaymentRequestDoc,
  adminNote: string = ''
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    throw new Error('admin_auth_required');
  }

  const reqRef = doc(db, 'payment_requests', req.id);
  const subRef = doc(db, 'subscriptions', req.uid);
  const subPath = `subscriptions/${req.uid}`;

  let subExists = false;
  let existingRedeemedCoupons: string[] = [];
  try {
    const snap = await getDoc(subRef);
    subExists = snap.exists();
    if (subExists) {
      const existingData = snap.data() as Partial<UserSubscriptionDoc>;
      if (Array.isArray(existingData.redeemedCoupons)) {
        existingRedeemedCoupons = existingData.redeemedCoupons;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, subPath);
  }

  const cleanedNote = adminNote.trim().slice(0, 240);
  const expiresAtMs = computeSubscriptionExpiryMs(req.interval);
  const expiresAtTs = Timestamp.fromMillis(expiresAtMs);
  const appliedCoupon = req.couponUsed === 'FRIENDCHESS' ? 'FRIENDCHESS' : '';
  const nextRedeemedCoupons = mergeRedeemedCoupons(existingRedeemedCoupons, appliedCoupon);
  const batch = writeBatch(db);

  batch.update(reqRef, {
    status: 'approved',
    adminNote: cleanedNote,
    reviewedBy: fbUser.uid,
    updatedAt: serverTimestamp(),
  });

  if (!subExists) {
    batch.set(subRef, {
      uid: req.uid,
      plan: req.planTier,
      planType: req.planTier,
      interval: req.interval,
      billingCycle: req.interval,
      status: 'active',
      method: req.method,
      lastTrxId: req.trxId,
      activatedBy: fbUser.uid,
      couponUsed: appliedCoupon,
      redeemedCoupons: nextRedeemedCoupons,
      expiresAtMs,
      expiresAt: expiresAtTs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(subRef, {
      plan: req.planTier,
      planType: req.planTier,
      interval: req.interval,
      billingCycle: req.interval,
      status: 'active',
      method: req.method,
      lastTrxId: req.trxId,
      activatedBy: fbUser.uid,
      couponUsed: appliedCoupon,
      redeemedCoupons: nextRedeemedCoupons,
      expiresAtMs,
      expiresAt: expiresAtTs,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payment_requests/${req.id}`);
  }
}

export async function rejectBdPaymentRequest(
  requestId: string,
  adminNote: string = ''
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    throw new Error('admin_auth_required');
  }

  const reqRef = doc(db, 'payment_requests', requestId);
  try {
    await updateDoc(reqRef, {
      status: 'rejected',
      adminNote: adminNote.trim().slice(0, 240),
      reviewedBy: fbUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payment_requests/${requestId}`);
  }
}

export function subscribeUserSubscription(
  uid: string,
  onUpdate: (sub: UserSubscriptionDoc | null) => void
): Unsubscribe {
  const path = `subscriptions/${uid}`;
  return onSnapshot(
    doc(db, 'subscriptions', uid),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as UserSubscriptionDoc);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch {
        // Error already structured & logged
      }
    }
  );
}
