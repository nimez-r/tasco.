export type UserRole = 'customer' | 'provider' | 'admin';

export interface SavedAddress {
  id: string;
  label: string;
  district: string;
  city: string;
  addressNote: string;
  isDefault?: boolean;
}

export interface CustomerPreferences {
  preferredContact: 'in_app_chat' | 'phone_call' | 'whatsapp';
  defaultTimeWindow:
    | 'Morning (8:00 AM – 12:00 PM)'
    | 'Afternoon (12:00 PM – 4:00 PM)'
    | 'Evening (4:00 PM – 7:00 PM)'
    | 'Flexible / Any time';
  notifyQuotes: boolean;
  notifyMessages: boolean;
  notifyPromotions: boolean;
}

export interface PasswordSecurityEvent {
  id: string;
  method: 'registration' | 'otp_reset' | 'self_change' | 'admin_reset';
  timestamp: string;
  actorLabel: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  district: string;
  city: string;
  avatarUrl: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  suspended: boolean;
  favorites: string[];
  recentSearches: string[];
  blockedProviderIds: string[];
  savedAddresses?: SavedAddress[];
  preferences?: CustomerPreferences;
  passwordUpdatedAt?: string;
  lastPasswordMethod?: PasswordSecurityEvent['method'];
  passwordHistory?: PasswordSecurityEvent[];
  createdAt: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  featured: boolean;
  subcategories: string[];
}

export interface PortfolioItem {
  id: string;
  title: string;
  imageUrl: string;
  caption: string;
}

export interface ProviderProfile {
  id: string;
  userId: string;
  displayName: string;
  businessName: string;
  tagline: string;
  bio: string;
  profilePhoto: string;
  coverPhoto: string;
  primaryCategoryId: string;
  subcategories: string[];
  skills: string[];
  experienceYears: number;
  district: string;
  city: string;
  coverageDistricts: string[];
  lat: number;
  lng: number;
  startingPriceLkr: number;
  priceUnit: 'per visit' | 'per hour' | 'per day' | 'per project';
  availabilityStatus: 'available' | 'busy' | 'by_appointment';
  workingHours: string;
  portfolio: PortfolioItem[];
  isVerified: boolean;
  idVerified: boolean;
  isFeatured: boolean;
  ratingAverage: number;
  reviewCount: number;
  completedJobsCount: number;
  responseTimeLabel: string;
  phone: string;
  email: string;
  suspended: boolean;
  createdAt: string;
}

export type RequestStatus =
  | 'pending'
  | 'quoted'
  | 'alternative_proposed'
  | 'accepted'
  | 'confirmed'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export interface QuotationDetails {
  amountLkr: number;
  breakdown: string;
  validUntil: string;
  estimatedDuration: string;
  createdAt: string;
}

export interface AlternativeProposal {
  date: string;
  time: string;
  note: string;
}

export interface ServiceRequest {
  id: string;
  customerId: string;
  customerName: string;
  providerId: string;
  providerName: string;
  categoryName: string;
  subcategory: string;
  title: string;
  description: string;
  district: string;
  city: string;
  addressNote: string;
  preferredDate: string;
  preferredTime: string;
  referencePhotos: string[];
  additionalRequirements: string;
  status: RequestStatus;
  quotation?: QuotationDetails;
  proposedAlternative?: AlternativeProposal;
  providerNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookingMessage {
  id: string;
  conversationId: string;
  requestId?: string;
  providerId: string;
  customerId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  recipientId: string;
  text: string;
  imageUrl?: string;
  createdAt: string;
}

export interface ReviewItem {
  id: string;
  requestId: string;
  providerId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  verifiedBooking: boolean;
  flagged: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'request' | 'quote' | 'booking' | 'message' | 'review' | 'system';
  relatedId?: string;
  read: boolean;
  createdAt: string;
}

export interface SupportReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'provider' | 'customer' | 'review' | 'platform';
  targetId: string;
  targetName: string;
  reason: string;
  details: string;
  status: 'open' | 'investigating' | 'resolved';
  createdAt: string;
}

export interface PlatformAnnouncement {
  id: string;
  title: string;
  message: string;
  active: boolean;
  createdAt: string;
}

export interface HomepageConfig {
  heroHeadline: string;
  heroSubheadline: string;
  frequentlyRequested: string[];
}
