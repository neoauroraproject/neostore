import { BadRequestException } from '@nestjs/common';
import { PlatformOrderStatus } from '@prisma/client';

/** Allowed order status transitions — Core never mutates status outside this graph. */
const ALLOWED: Record<PlatformOrderStatus, PlatformOrderStatus[]> = {
  PendingPayment: [
    PlatformOrderStatus.Paid,
    PlatformOrderStatus.Cancelled,
    PlatformOrderStatus.Refunded,
  ],
  Paid: [
    PlatformOrderStatus.Processing,
    PlatformOrderStatus.Delivered,
    PlatformOrderStatus.Completed,
    PlatformOrderStatus.Cancelled,
    PlatformOrderStatus.Refunded,
  ],
  Processing: [
    PlatformOrderStatus.Delivered,
    PlatformOrderStatus.Completed,
    PlatformOrderStatus.Cancelled,
    PlatformOrderStatus.Refunded,
    PlatformOrderStatus.Disputed,
    PlatformOrderStatus.Processing, // provision retry stays Processing
  ],
  Delivered: [
    PlatformOrderStatus.Completed,
    PlatformOrderStatus.Refunded,
    PlatformOrderStatus.Disputed,
  ],
  Completed: [PlatformOrderStatus.Refunded, PlatformOrderStatus.Disputed],
  Cancelled: [],
  Refunded: [],
  Disputed: [
    PlatformOrderStatus.Processing,
    PlatformOrderStatus.Refunded,
    PlatformOrderStatus.Cancelled,
    PlatformOrderStatus.Completed,
  ],
};

export function canTransition(from: PlatformOrderStatus, to: PlatformOrderStatus): boolean {
  if (from === to && from === PlatformOrderStatus.Processing) return true;
  return (ALLOWED[from] || []).includes(to);
}

export function assertTransition(from: PlatformOrderStatus, to: PlatformOrderStatus) {
  if (!canTransition(from, to)) {
    throw new BadRequestException(`Illegal order transition: ${from} → ${to}`);
  }
}

export function isTerminal(status: PlatformOrderStatus) {
  return (
    status === PlatformOrderStatus.Cancelled ||
    status === PlatformOrderStatus.Refunded ||
    (ALLOWED[status] || []).length === 0
  );
}

export function isPaidLike(status: PlatformOrderStatus) {
  return (
    status === PlatformOrderStatus.Paid ||
    status === PlatformOrderStatus.Processing ||
    status === PlatformOrderStatus.Delivered ||
    status === PlatformOrderStatus.Completed
  );
}

export { ALLOWED as ORDER_TRANSITIONS };
