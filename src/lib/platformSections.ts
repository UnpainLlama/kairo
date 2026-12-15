export type SectionState = 'enabled' | 'disabled' | 'unavailable';

export type PlatformSection = {
  id: 'movies' | 'anime';
  label: string;
  enabled: boolean;
  status: SectionState;
  catalogueStatus?: SectionState;
  catalogueLabel?: string;
};

export type PlatformSectionsResponse = {
  sections: PlatformSection[];
};
