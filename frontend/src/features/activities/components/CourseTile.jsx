import { Link } from 'react-router';

/** Tarjeta de curso redonda: arriba una franja curva del color de la materia con docente y grado; abajo la materia. */
export function CourseTile({ course, to, badge, children }) {
  const [section, subject] = course.name.includes(' · ') ? course.name.split(' · ') : [null, course.name];
  const color = course.color ?? '#1a73e8';

  return (
    <article className="relative aspect-square w-full overflow-hidden rounded-full border-[6px] border-zinc-900 bg-white transition-shadow hover:shadow-card-hover">
      <div
        className="absolute top-[-42%] left-1/2 h-[96%] w-[118%] -translate-x-1/2 rounded-[50%] border-[6px] border-zinc-900"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      <div className="absolute inset-x-0 top-[8%] flex h-[40%] flex-col items-center justify-between text-white">
        <p className="max-w-[60%] truncate text-sm font-bold tracking-wide">{course.teacherName ?? 'Docente'}</p>
        <span
          className="flex aspect-square w-[26%] items-center justify-center rounded-full border-[4px] border-zinc-900 bg-white text-2xl font-extrabold"
          style={{ color }}
          aria-hidden="true"
        >
          {subject.charAt(0).toUpperCase()}
        </span>
        <p className="text-sm font-bold tracking-wide">{section}</p>
      </div>
      <div className="absolute inset-x-[12%] top-[58%] flex flex-col items-center text-center">
        <p className="max-w-full truncate text-2xl leading-tight font-extrabold" style={{ color }}>
          {subject}
        </p>
        <p className="mt-1 text-xs font-medium tracking-wide text-zinc-500">{course.studentCount} estudiantes</p>
        {badge && <div className="mt-1.5 flex justify-center">{badge}</div>}
        {children && <div className="relative z-20 mt-2 flex justify-center gap-1">{children}</div>}
      </div>
      <Link to={to} className="absolute inset-0 z-10 rounded-full focus-visible:ring-4 focus-visible:ring-brand-300 focus-visible:outline-none" aria-label={`Abrir ${subject}${section ? ` · ${section}` : ''}`} />
    </article>
  );
}
