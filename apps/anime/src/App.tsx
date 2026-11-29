import { Link, Navigate, Route, Routes, useParams } from 'react-router-dom';

type PlaceholderProps = {
  eyebrow?: string;
  title: string;
  description: string;
  detail?: string;
};

function Placeholder({ eyebrow = 'KAIRO ANIME', title, description, detail }: PlaceholderProps) {
  return (
    <main className="anime-page">
      <section className="anime-placeholder">
        <p className="anime-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="anime-description">{description}</p>
        {detail && <p className="anime-detail">{detail}</p>}
        <p className="anime-next">The page shell is in place. Miruro data and page functionality are added in the next implementation step.</p>
      </section>
    </main>
  );
}

function AnimeDetailRoute() {
  const { id = '' } = useParams();
  return <Placeholder title="Anime details" description="Anime synopsis, scores, genres, characters, staff and related titles." detail={`Requested anime identifier: ${id}`} />;
}

function WatchRoute() {
  const { slug = '', episodeNumber = '1' } = useParams();
  return <Placeholder eyebrow="KAIRO PLAYER" title="Watch anime" description="Episode selection, sub/dub, provider embeds and watch progress." detail={`Title: ${slug} · Episode: ${episodeNumber}`} />;
}

function CompareRoute() {
  const { first = '', second = '' } = useParams();
  return <Placeholder title="Compare anime" description="Compare two titles side by side." detail={`${first} vs ${second}`} />;
}

function CharacterRoute() {
  const { id = '' } = useParams();
  return <Placeholder title="Character" description="Character profile, voice actors and appearances." detail={`Character identifier: ${id}`} />;
}

function StaffRoute() {
  const { id = '' } = useParams();
  return <Placeholder title="Staff profile" description="Anime staff profile and credited works." detail={`Staff identifier: ${id}`} />;
}

export default function App() {
  return (
    <div className="anime-app">
      <header className="anime-header">
        <Link className="anime-brand" to="/anime" aria-label="Kairo Anime home">KAIRO<span>ANIME</span></Link>
        <nav className="anime-nav" aria-label="Anime navigation">
          <Link to="/anime">Home</Link>
          <Link to="/browse/trending">Trending</Link>
          <Link to="/browse">Browse</Link>
          <Link to="/search">Search</Link>
          <Link to="/schedule">Schedule</Link>
        </nav>
        <a className="anime-return" href="/">Kairo</a>
      </header>

      <Routes>
        <Route path="/" element={<Navigate to="/anime" replace />} />
        <Route path="/anime" element={<Placeholder title="Anime" description="A new Anime experience is being built here, powered by Miruro." />} />
        <Route path="/anime/:id" element={<AnimeDetailRoute />} />
        <Route path="/search" element={<Placeholder title="Search anime" description="Search titles and get fast autocomplete suggestions." />} />
        <Route path="/browse" element={<Placeholder title="Browse anime" description="Filter anime by genre, tags, year, season, format, status and studio." />} />
        <Route path="/browse/*" element={<Placeholder title="Browse anime" description="Explore trending, popular, genres, seasons and filtered collections." />} />
        <Route path="/watch/:slug/:episodeNumber" element={<WatchRoute />} />
        <Route path="/schedule" element={<Placeholder title="Airing schedule" description="Explore the weekly anime airing schedule." />} />
        <Route path="/calendar" element={<Placeholder title="Anime calendar" description="Explore the monthly anime calendar." />} />
        <Route path="/character/:id" element={<CharacterRoute />} />
        <Route path="/staff/:id" element={<StaffRoute />} />
        <Route path="/compare/:first/:second" element={<CompareRoute />} />
        <Route path="/stats" element={<Placeholder title="Anime statistics" description="Explore genre statistics and title timelines." />} />
        <Route path="*" element={<Placeholder title="Page not found" description="This Anime route does not exist." />} />
      </Routes>
    </div>
  );
}
