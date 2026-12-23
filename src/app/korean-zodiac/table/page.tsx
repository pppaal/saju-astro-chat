// The table of twelve, before anybody sits down. Type a birth year, take a seat, send the table to somebody.
// Everything that comes after stands in the address: /korean-zodiac/table/ox-rabbit is the same screen with two people.
import { getServerLocale } from '@/components/seo/SEO'
import { tableMetadata } from './metadata'
import { TableView } from './TableView'

export async function generateMetadata() {
  return tableMetadata([], await getServerLocale())
}

export default async function TablePage() {
  return <TableView seats={[]} locale={await getServerLocale()} now={new Date()} />
}
