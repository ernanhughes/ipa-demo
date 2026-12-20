import { Link, useSearchParams } from "react-router-dom";
import { BookOpen, GraduationCap, Search, MessagesSquare, ExternalLink, Library } from "lucide-react";
import catalogue from "./courses.json";
import libraryPhoto from "./library.webp";

const base = "https://www.ipa.ie/courses/all-courses/";
const { courses, disciplines, types } = catalogue;

export function Brand() {
  return <Link to="/" className="ipaBrand">
    <Library aria-hidden size={43} strokeWidth={1.8} />
    <span>IPA Library<small>Independent demo</small></span>
  </Link>;
}

export function Landing({ browse, research, summary }: {
  browse: string; research: string; summary: string;
}) {
  const links = [
    { to: browse, Icon: BookOpen, label: "Browse the library" },
    { to: "/courses", Icon: GraduationCap, label: "Explore IPA courses" },
    { to: research, Icon: MessagesSquare, label: "Ask a research question" },
  ];
  return <>
    <h1 className="ipaTitle">IPA Library</h1>
    <section className="ipaServices">
      <div>
        <h2>Library services</h2>
        <p>{summary}</p>
        <div className="ipaLinks">
          {links.map(({ to, Icon, label }) => <Link key={to} to={to}>
            <Icon aria-hidden size={27} />{label}
          </Link>)}
        </div>
      </div>
      <a href="https://www.ipa.ie/library/" className="ipaPhoto">
        <img src={libraryPhoto} alt="Curved shelves in a library" />
        <span>Visit the IPA Library <ExternalLink size={17} aria-hidden /></span>
      </a>
    </section>
  </>;
}

const topics: [RegExp, string][] = [
  [/ai guidelines|guidelines.*\bai\b/i, "implementing-the-ai-guidelines"],
  [/\bai\b|artificial intelligence|hallucination/i, "ai-essentials"],
  [/procurement/i, "certificate-in-public-procurement"],
  [/gdpr|data protection|privacy/i, "certificate-in-gdpr-and-data-protection"],
  [/open data.*publi|publi(?:sh|cation).*open data/i, "publishing-open-data"],
  [/open data/i, "open-data-introduction"],
  [/data governance|corporate governance/i, "professional-certificate-in-governance"],
  [/data strategy|data management|metadata/i, "practical-data-management-and-reporting-with-power-bi"],
  [/employment law/i, "employment-law-essentials"],
  [/workforce|human resources?|people strategy|future of work|public service agreement/i, "diploma-in-human-resource-management"],
  [/local (government|authorit|democracy|planning)/i, "local-government-policy-in-practice"],
  [/healthcare|health services/i, "diploma-in-health-services-policy"],
  [/climate|sustainabil/i, "climate-action-and-sustainability-governance"],
  [/housing/i, "certificate-in-housing-studies"],
  [/human rights|equality/i, "professional-diploma-in-human-rights-and-equality"],
  [/project management/i, "project-management-in-practice"],
  [/impact analysis|regulation|policy analysis|expenditure/i, "postgraduate-diploma-in-policy-analysis"],
  [/service design|community engagement|accessibility/i, "human-centred-design-fundamentals"],
  [/transformation|renewal|change management/i, "essentials-of-change-management"],
  [/digital|egovernment|\bict\b|innovation/i, "professional-diploma-in-public-service-innovation"],
  [/governance/i, "professional-certificate-in-governance"],
];

export function relatedCourse(title: string, subjects: string[]) {
  for (const text of [title, subjects.join(" ")]) {
    const rule = topics.find(([pattern]) => pattern.test(text));
    if (rule) return courses.find(c => c.slug === rule[1]);
  }
}

export function CourseLink({title, subjects}: {title:string; subjects:string[]}) {
  const match = relatedCourse(title, subjects);
  return match ? <a className="ipaInline" href={base+match.slug+"/"} target="_blank" rel="noreferrer">
    <GraduationCap size={19} aria-hidden /> Related course · {match.title}
  </a> : null;
}

export function RelatedCourse({ title, subjects }: {title: string; subjects: string[]}) {
  const course = relatedCourse(title, subjects);
  return <aside className="ipaRelated">
    <GraduationCap size={30} aria-hidden />
    {course && <div><strong>Related IPA course</strong>
      <a href={base + course.slug + "/"} target="_blank" rel="noreferrer">{course.title} <ExternalLink aria-hidden size={15}/></a>
    </div>}
    <Link to="/courses">Browse all IPA courses</Link>
  </aside>;
}

export function Courses() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const discipline = params.get("discipline") || "";
  const type = params.get("type") || "";
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, {replace:true});
  }
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = courses.filter(c => (!type || c.types.includes(type)) &&
    (!discipline || c.disciplines.includes(discipline)) &&
    terms.every(term => c.title.toLowerCase().includes(term)));
  return <div className="ipaCourses">
    <h1 className="ipaTitle">IPA courses</h1>
    <p>Courses listed on 20 December 2026. Visit the <a href={base}>IPA catalogue</a> for dates, fees and applications.</p>
    <div className="ipaFilters">
      <label>Search courses
        <span><Search size={19} aria-hidden />
          <input type="search" value={query} placeholder="Course title" onChange={e => {
            change("q", e.target.value);
          }}/>
        </span>
      </label>
      <label>Discipline
        <select value={discipline} onChange={e => change("discipline", e.target.value)}>
          <option value="">All disciplines</option>
          {disciplines.map(d => <option key={d}>{d}</option>)}
        </select>
      </label>
      <label>Course type
        <select value={type} onChange={e => change("type", e.target.value)}>
          <option value="">All course types</option>
          {types.map(t => <option key={t}>{t}</option>)}
        </select>
      </label>
      <button onClick={() => {setParams({});}}>Clear filters</button>
    </div>
    <h2 aria-live="polite">{results.length} {results.length === 1 ? "course" : "courses"}</h2>
    {!results.length && <p>Try a different title or clear the filters.</p>}
    {results.map(c => <a className="ipaCourse" key={c.slug} href={base+c.slug+"/"} target="_blank" rel="noreferrer">
      <div><strong>{c.title}</strong>
        <span>{[...c.types, ...c.disciplines].join(" · ")}</span>
      </div>
      <ExternalLink size={20} aria-hidden />
    </a>)}
  </div>;
}
