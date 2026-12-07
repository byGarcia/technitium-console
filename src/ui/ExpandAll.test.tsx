import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ExpandAll, useDetails } from './ExpandAll'
import { RowAction, Table } from './Table'

function Row({ name }: { name: string }) {
  const [open, setOpen] = useDetails()
  return (
    <>
      <tr>
        <td>{name}</td>
        <td>
          <RowAction
            icon={open ? 'chevronDown' : 'chevronRight'}
            name="Details"
            aria-label={`Details for ${name}`}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          />
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={2}>{`All about ${name}`}</td>
        </tr>
      )}
    </>
  )
}

function Rows({ names }: { names: string[] }) {
  return (
    <Table
      header={
        <>
          <th>Name</th>
          <th>
            <ExpandAll />
          </th>
        </>
      }
    >
      {names.map((n) => (
        <Row key={n} name={n} />
      ))}
    </Table>
  )
}

const opened = () => screen.queryAllByText(/^All about /).map((e) => e.textContent)

describe('ExpandAll', () => {
  it('opens every row, then closes every row', async () => {
    render(<Rows names={['a', 'b', 'c']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(opened()).toEqual(['All about a', 'All about b', 'All about c'])
    await userEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(opened()).toEqual([])
  })

  it('offers Expand all again once a row is closed by hand, and opens only what is closed', async () => {
    render(<Rows names={['a', 'b']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    await userEvent.click(screen.getByRole('button', { name: 'Details for a' }))
    expect(opened()).toEqual(['All about b'])
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(opened()).toEqual(['All about a', 'All about b'])
    expect(screen.getByRole('button', { name: 'Collapse all' })).toBeInTheDocument()
  })

  it('a row that arrives after the press starts as the press left the others', async () => {
    const { rerender } = render(<Rows names={['a']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    rerender(<Rows names={['b', 'c']} />)
    expect(opened()).toEqual(['All about b', 'All about c'])
    expect(screen.getByRole('button', { name: 'Collapse all' })).toBeInTheDocument()
  })

  it('is disabled, not hidden, with no row to open', () => {
    render(<Rows names={[]} />)
    expect(screen.getByRole('button', { name: 'Expand all' })).toBeDisabled()
  })
})
