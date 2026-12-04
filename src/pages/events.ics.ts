import type { APIRoute } from 'astro';
import { buildCalendar, calendarFileName } from '../lib/events';

export const prerender = true;

export const GET: APIRoute = () => {
  return new Response(buildCalendar(), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${calendarFileName}"`,
    },
  });
};
