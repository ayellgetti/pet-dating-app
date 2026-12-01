// Development drafts summarising the product rules. A lawyer must replace them before launch.
// Shown by the owner app and the marketing site, so both always say the same thing.
export const LEGAL_DRAFTS: Record<string, { title: string; points: string[] }> = {
  terms: {
    title: 'Terms (draft)',
    points: [
      'You must be 18 or older.',
      'Domestic pets only. No wildlife and no unlawful ownership.',
      'No selling, buying, trafficking, fighting or exploiting animals.',
      'A match is not veterinary advice or proof that animals are compatible.',
    ],
  },
  privacy: {
    title: 'Privacy notice (draft)',
    points: [
      'We collect your email, password (stored only as a hash), name and date of birth to run your account.',
      'Your profile and location are hidden unless you turn them on. We do not collect your exact address.',
      'Photos you upload have location data removed.',
      'You can ask for your account to be deleted.',
    ],
  },
  'community-rules': {
    title: 'Community rules (draft)',
    points: [
      'Put animal welfare first.',
      'Be honest about yourself and your pet.',
      'No harassment, scams, spam or commercial solicitation.',
      'Report and block anyone who behaves unsafely.',
    ],
  },
};
