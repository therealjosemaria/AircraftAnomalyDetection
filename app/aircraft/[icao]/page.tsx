import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import AircraftDetails from '../../../components/AircraftDetails';
export const metadata: Metadata = { title: 'Aircraft · Aircraft Anomaly Detection' };
export default async function AircraftPage({ params }: { params: Promise<{ icao: string }> }) {
  const { icao } = await params;
  if (!/^[a-f0-9]{6}$/i.test(icao)) notFound();
  return <AircraftDetails icao={icao.toLowerCase()} />;
}
