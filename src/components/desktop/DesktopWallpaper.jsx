import KoiWallpaper from './KoiWallpaper'

export default function DesktopWallpaper({ start, paused }) {
  return (
    <div className="os-wallpaper" aria-hidden="true">
      <KoiWallpaper start={start} paused={paused} />
    </div>
  )
}
