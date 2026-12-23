// A table that somebody sent. The address is all there is: animals in wheel order, no names, no years, no database.
import { notFound } from 'next/navigation'
import { getServerLocale } from '@/components/seo/SEO'
import { readSeats } from '@/lib/zodiacYear/table'
import { tableMetadata } from '../metadata'
import { TableView } from '../TableView'

type Props = { params: Promise<{ seats: string }> }

async function seatsOf({ params }: Props) {
  return readSeats((await params).seats) ?? notFound()
}

export async function generateMetadata(props: Props) {
  return tableMetadata(await seatsOf(props), await getServerLocale())
}

export default async function SentTablePage(props: Props) {
  return (
    <TableView seats={await seatsOf(props)} locale={await getServerLocale()} now={new Date()} />
  )
}
