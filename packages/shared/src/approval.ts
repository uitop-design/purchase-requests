export const USER_ROLES = ['EMPLOYEE', 'BUYER', 'FINANCE', 'DIRECTOR'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const APPROVAL_STAGES = ['MANAGER', 'FINANCE', 'DIRECTOR'] as const;
export type ApprovalStage = (typeof APPROVAL_STAGES)[number];

export const STAGE_LABELS: Record<ApprovalStage, string> = {
  MANAGER: 'Department manager',
  FINANCE: 'Finance',
  DIRECTOR: 'Director',
};

/** Request total, in cents, from which each stage has to sign. */
export const STAGE_THRESHOLDS: Record<ApprovalStage, number> = {
  MANAGER: 0,
  FINANCE: 1_000_00,
  DIRECTOR: 10_000_00,
};

/**
 * Stages a request goes through, in order. A request that does not fit into what is left of the
 * department's quarterly limit needs every signature, however small it is.
 */
export function approvalRoute(total: number, overLimit: boolean): ApprovalStage[] {
  return APPROVAL_STAGES.filter((stage) => overLimit || total >= STAGE_THRESHOLDS[stage]);
}

export interface Signer {
  id: string;
  role: UserRole;
}

/**
 * Nobody signs their own request. When the requester runs the department (or it has no manager),
 * a director stands in for the manager stage.
 */
export function canSignStage(
  stage: ApprovalStage,
  user: Signer,
  request: { requesterId: string; managerId: string | null },
): boolean {
  if (user.id === request.requesterId) return false;
  if (stage === 'FINANCE') return user.role === 'FINANCE';
  if (stage === 'DIRECTOR') return user.role === 'DIRECTOR';
  const managerCanSign = request.managerId !== null && request.managerId !== request.requesterId;
  return managerCanSign ? user.id === request.managerId : user.role === 'DIRECTOR';
}
