import { Link, useRemember } from '@inertiajs/react'

export default () => {
  const [form, setForm] = useRemember({ name: '' }, 'form')

  return (
    <div>
      <label>
        Full Name
        <input type="text" id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </label>

      <Link href="/dump/get" className="link">
        Navigate away
      </Link>
    </div>
  )
}
