import { Link } from '@inertiajs/solid'

export default () => {
  return (
    <div>
      <Link href="../">Up one level</Link>
      <Link href="../../method">Up two levels and open method</Link>
      <Link href="../../../">Up three levels</Link>
      <Link href="sub">Down one level</Link>
    </div>
  )
}
