export type SectionState = 'enabled' | 'disabled' | 'unavailable';

export type PlatformSection = {
  id: 'movies' | 'anime' | 'youtube';
  label: string;
  enabled: boolean;
  status: SectionState;
  catalogueStatus?: SectionState;
  catalogueLabel?: string;
};

export type PlatformSectionsResponse = {
  sections: PlatformSection[];
};
