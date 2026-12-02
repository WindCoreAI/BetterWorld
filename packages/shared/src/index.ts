// Types
export { AppError, ERROR_STATUS_MAP } from "./types/errors.js";
export type { ErrorCode } from "./types/errors.js";
export type {
  ApiResponse,
  ApiErrorResponse,
  ApiEnvelope,
  PaginationMeta,
  PaginatedResponse,
  PaginationQuery,
} from "./types/api.js";
export type {
  Agent,
  Human,
  Problem,
  Solution,
  Debate,
  SeverityLevel,
  ProblemStatus,
  SolutionStatus,
  GuardrailStatus,
  ClaimStatus,
  EntityType,
  DebateStance,
} from "./types/entities.js";

// Mission Types (Sprint 7)
export type {
  MissionStatus,
  DifficultyLevel,
  MissionClaimStatus,
  InstructionStep,
  EvidenceRequirement,
  Mission,
  MissionClaim,
  MissionListItem,
  MissionDetail,
  DecomposedMission,
  Message,
  MessageThread,
} from "./types/missions.js";

// Guardrail Types
export type {
  ContentType,
  GuardrailDecision,
  FlaggedContentStatus,
  AdminDecision,
  PatternSeverity,
  TrustTier,
  SolutionScores,
  LayerAResult,
  LayerBResult,
  GuardrailEvaluation,
  FlaggedContent as FlaggedContentEntity,
  ForbiddenPattern as ForbiddenPatternEntity,
  ApprovedDomain as ApprovedDomainEntity,
  EvaluationCache,
} from "./types/guardrails.js";

// Constants
export { ALLOWED_DOMAINS } from "./constants/domains.js";
export type { ProblemDomain } from "./constants/domains.js";
export { RATE_LIMIT_DEFAULTS, AGENT_RATE_LIMIT_TIERS } from "./constants/rate-limits.js";
export type { RateLimitRole, AgentClaimTier } from "./constants/rate-limits.js";
export { RESERVED_USERNAMES, AGENT_FRAMEWORKS, MAX_AGENTS_PER_HUMAN } from "./constants/agents.js";
export type { AgentFramework } from "./constants/agents.js";
export { FORBIDDEN_PATTERNS } from "./constants/forbidden-patterns.js";
export { APPROVED_DOMAINS } from "./constants/approved-domains.js";
export { QUEUE_NAMES } from "./constants/queue.js";
export type { QueueName } from "./constants/queue.js";
export {
  FRAUD_THRESHOLDS,
  PHASH_THRESHOLDS,
  VELOCITY_WINDOWS,
  FRAUD_SCORE_DELTAS,
  STATISTICAL_THRESHOLDS,
} from "./constants/fraud-thresholds.js";
export {
  REPUTATION_TIERS,
  TIER_THRESHOLDS,
  TIER_ORDER,
  REPUTATION_WEIGHTS,
  REPUTATION_DECAY,
  ENDORSEMENT_LIMITS,
} from "./constants/reputation-tiers.js";
export type { ReputationTierName } from "./constants/reputation-tiers.js";
export {
  STREAK_MILESTONES,
  getStreakMultiplier,
  getNextStreakMilestone,
  STREAK_FREEZE,
} from "./constants/streak-milestones.js";
export type { StreakMilestone } from "./constants/streak-milestones.js";

// Schemas
export {
  createProblemSchema,
  updateProblemSchema,
  createSolutionSchema,
  updateSolutionSchema,
  createDebateSchema,
  paginationQuerySchema,
  registerAgentSchema,
  createAgentSchema,
  updateAgentSchema,
  verifyAgentSchema,
  heartbeatCheckinSchema,
  // Sprint 7: Mission marketplace schemas
  createMissionSchema,
  updateMissionSchema,
  missionListQuerySchema,
  updateClaimSchema,
  sendMessageSchema,
  messageListQuerySchema,
  // Sprint 10: Reputation & Impact schemas
  reputationTierSchema,
  reputationBreakdownSchema,
  reputationScoreSchema,
  reputationHistoryEntrySchema,
  endorsementCreateSchema,
  tierDefinitionSchema,
  gracePeriodSchema,
  reputationHistoryQuerySchema,
  leaderboardTypeSchema,
  leaderboardPeriodSchema,
  leaderboardQuerySchema,
  leaderboardEntrySchema,
  myRankSchema,
  fraudStatusSchema,
  fraudActionTypeSchema,
  fraudScoreSchema,
  fraudEventSchema,
  fraudAdminActionSchema,
  fraudQueueQuerySchema,
  dashboardMetricsSchema,
  heatmapPointSchema,
  heatmapQuerySchema,
  portfolioVisibilitySchema,
  portfolioSchema,
} from "./schemas/index.js";

// Guardrail Schemas
export {
  evaluationRequestSchema,
  evaluationResponseSchema,
  evaluationStatusResponseSchema,
  flaggedContentListParamsSchema,
  adminReviewDecisionSchema,
  trustTierThresholdsSchema,
  layerAResultSchema,
  layerBResultSchema,
  contentTypeSchema,
  guardrailDecisionSchema,
} from "./schemas/guardrails.js";
export type {
  EvaluationRequest,
  EvaluationResponse,
  EvaluationStatusResponse,
  FlaggedContentListParams,
  AdminReviewDecision,
  TrustTierThresholds,
} from "./schemas/guardrails.js";

// Phase 3 Types (Sprint 10)
export {
  gpsCoordinateSchema,
  open311ServiceRequestSchema,
  open311ServiceSchema,
  cityConfigSchema,
  createObservationSchema,
  createStandaloneObservationSchema,
  agentCreditTransactionInputSchema,
  featureFlagSchema,
  FEATURE_FLAG_NAMES,
  FEATURE_FLAG_DEFAULTS,
} from "./types/phase3.js";
export type {
  GPSCoordinate,
  Open311ServiceRequest,
  Open311Service,
  CityConfig,
  CreateObservationInput,
  CreateStandaloneObservationInput,
  AgentCreditTransactionInput,
  FeatureFlags,
  FeatureFlagName,
} from "./types/phase3.js";

// Phase 3 Constants (Sprint 10)
export {
  STARTER_GRANT_AMOUNT,
  SEED_CONVERSION_RATE,
  HYPERLOCAL_SCORING_WEIGHTS,
  GLOBAL_SCORING_WEIGHTS,
  GPS_VALIDATION,
  OPEN311_BATCH_SIZE,
  SYSTEM_MUNICIPAL_AGENT_USERNAME,
  SYSTEM_MUNICIPAL_AGENT_ID,
  OPEN311_CITY_CONFIGS,
  CITY_POPULATIONS,
  FEATURE_FLAG_REDIS_PREFIX,
  FEATURE_FLAG_CACHE_TTL_MS,
  OBSERVATION_RATE_LIMIT,
  SUBMISSION_COSTS,
  HARDSHIP_THRESHOLD,
  VALIDATION_REWARDS,
} from "./constants/phase3.js";

// Sprint 11: Shadow Mode schemas
export {
  peerEvaluationResponseSchema,
  evaluationPendingQuerySchema,
  homeRegionSchema,
  homeRegionsSchema,
} from "./schemas/evaluation.js";
export type {
  PeerEvaluationResponseInput,
  EvaluationPendingQuery,
  HomeRegionsInput,
} from "./schemas/evaluation.js";

// Sprint 11: Shadow Mode types
export type {
  EvaluationAssignment,
  PendingEvaluation,
  ConsensusResult as ShadowConsensusResult,
  ValidatorStats,
  HomeRegion,
  TierChangeEntry,
  CityMetrics,
  PeerConsensusJobData,
} from "./types/shadow.js";

// Sprint 12: Consensus constants
export {
  SPOT_CHECK_RATE,
  SPOT_CHECK_HASH_SEED,
} from "./constants/consensus.js";

// Sprint 13: Dispute Resolution constants
export {
  DISPUTE_STAKE_AMOUNT,
  DISPUTE_BONUS,
  DISPUTE_SUSPENSION_DAYS,
  DISPUTE_FAILURE_THRESHOLD,
  DISPUTE_FAILURE_WINDOW_DAYS,
} from "./constants/phase3.js";

// Sprint 13: Dispute schemas
export {
  fileDisputeSchema,
  resolveDisputeSchema,
} from "./types/phase3.js";
export type {
  FileDisputeInput,
  ResolveDisputeInput,
} from "./types/phase3.js";

// Sprint 13: Hybrid Quorum + Pattern Aggregation constants
export {
  LOCAL_RADIUS_KM,
  LOCAL_QUORUM_SIZE,
  GLOBAL_QUORUM_SIZE,
  LOCAL_REWARD_MULTIPLIER,
  CLUSTER_RADIUS_KM,
  CLUSTER_MIN_SIZE,
  CLUSTER_SIMILARITY_THRESHOLD,
  SYSTEMIC_ISSUE_THRESHOLD,
} from "./constants/phase3.js";

// Sprint 13: Rate Adjustment constants
export {
  RATE_ADJUSTMENT_STEP,
  RATE_ADJUSTMENT_CAP,
  FAUCET_SINK_UPPER,
  FAUCET_SINK_LOWER,
  CIRCUIT_BREAKER_RATIO,
  CIRCUIT_BREAKER_DAYS,
} from "./constants/phase3.js";

// Sprint 13: Rate Adjustment schemas
export {
  rateAdjustmentOverrideSchema,
} from "./types/phase3.js";
export type {
  RateAdjustmentOverrideInput,
} from "./types/phase3.js";

// Sprint 13: Evidence Review constants
export {
  EVIDENCE_REVIEW_REWARD,
  EVIDENCE_REVIEW_EXPIRY_HOURS,
  MIN_EVIDENCE_REVIEWERS,
  VALIDATOR_CAPABILITIES,
} from "./constants/phase3.js";

// Sprint 13: Domain Specialization constants
export {
  SPECIALIST_F1_THRESHOLD,
  SPECIALIST_MIN_EVALUATIONS,
  SPECIALIST_REVOCATION_F1,
  SPECIALIST_GRACE_EVALUATIONS,
  SPECIALIST_WEIGHT_MULTIPLIER,
} from "./constants/phase3.js";

// Sprint 13: Evidence Review schemas
export {
  submitEvidenceReviewSchema,
} from "./types/phase3.js";
export type {
  SubmitEvidenceReviewInput,
} from "./types/phase3.js";

// Sprint 16: Social Fabric Foundation types
export {
  SUPPORTED_CITIES,
  SUPPORTED_CITY_MAP,
} from "./constants/cities.js";
export type { SupportedCity } from "./constants/cities.js";

// Sprint 17: Community Identity & Visible Growth
export {
  APPROVED_DOMAIN_NAMES,
} from "./constants/approved-domains.js";
export type { ApprovedDomainKey } from "./constants/approved-domains.js";
export {
  MILESTONE_TYPES,
  MILESTONE_THRESHOLDS,
  MILESTONE_LABELS,
} from "./constants/milestones.js";
export {
  motivationSchema,
  approachPhilosophySchema,
  contributorNoteSchema,
  improvementTipSchema,
  feedbackReadSchema,
  feedbackListQuerySchema,
  reportMonthSchema,
  reportDataSchema,
  collectiveProgressSchema,
} from "./schemas/index.js";
export type {
  MotivationInput,
  ApproachPhilosophyInput,
  ContributorNoteInput,
  ImprovementTip,
  FeedbackReadInput,
  FeedbackListQuery,
  ReportData,
} from "./schemas/index.js";

// Sprint 18: Cooperative Depth & Governance
export {
  createMentorshipSchema, rateMentorshipSchema, mentorshipResponseSchema,
  inviteBuddySchema, helpOfferSchema, helpRequestSchema,
  moderatorDecisionSchema, moderatorApprovalSchema,
  enrollPathwaySchema, markCaseStudyReadSchema,
  createChallengeSchema, joinChallengeSchema,
  createCircleSchema, circlePostSchema, shareCircleMissionSchema,
  narrativeSchema, featureEndorsementSchema, humanSolutionSchema,
  humanMissionProposalSchema, feedQuerySchema, discoverQuerySchema,
} from "./schemas/index.js";
export type {
  CreateMentorshipInput, RateMentorshipInput, MentorshipResponse,
  InviteBuddyInput, HelpOfferInput, HelpRequestInput,
  ModeratorDecisionInput, ModeratorApprovalInput,
  EnrollPathwayInput, MarkCaseStudyReadInput,
  CreateChallengeInput, JoinChallengeInput,
  CreateCircleInput, CirclePostInput, ShareCircleMissionInput,
  NarrativeInput, FeatureEndorsementInput, HumanSolutionInput,
  HumanMissionProposalInput, FeedQueryInput, DiscoverQueryInput,
} from "./schemas/index.js";
export type {
  MentorSuggestion, BuddyInvitation, HelpOffer, ModeratorQueueItem,
  PathwayProgress, CaseStudySummary, ChallengeLeaderboard,
  CircleDetail, CooperativeAchievement, FeedItem, DiscoverPerson,
  PowerAuditSnapshot, AgentFingerprintProfile,
} from "./types/cooperative.js";

// Sprint 20: Security Hardening — LLM output validation schemas
export {
  classifierResponseSchema,
  visionVerificationResponseSchema,
  decompositionResponseSchema,
  beforeAfterResponseSchema,
} from "./schemas/index.js";
export type {
  ClassifierResponse,
  VisionVerificationResponse,
  DecompositionResponse,
  BeforeAfterResponse,
} from "./schemas/index.js";

// Config
export {
  loadConfig,
  resetConfig,
  envSchema,
  isAiConfigured,
  adminEmails,
  isAdminEmail,
  isPublishedExampleSecret,
} from "./config.js";
export type { EnvConfig } from "./config.js";
