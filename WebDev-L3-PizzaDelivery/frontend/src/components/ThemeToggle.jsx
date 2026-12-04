import { useTheme } from '../context/ThemeContext'

export default function ThemeToggle({ compact = false, style = {} }) {
  const { isDark, toggleTheme } = useTheme()

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: compact ? 0 : 6,
        padding: compact ? '0' : '7px 12px',
        width: compact ? 38 : 'auto',
        height: compact ? 38 : 36,
        borderRadius: compact ? 10 : 999,
        border: '1.5px solid rgba(255, 140, 66, 0.35)',
        background: isDark ? 'rgba(255, 140, 66, 0.16)' : 'rgba(255, 255, 255, 0.1)',
        color: isDark ? '#FFD700' : '#fff',
        fontWeight: 800,
        fontSize: '0.8rem',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        flexShrink: 0,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      <span style={{ fontSize: compact ? 16 : 15, lineHeight: 1 }}>
        {isDark ? '☀️' : '🌙'}
      </span>
      {!compact && (
        <span>{isDark ? 'Light' : 'Dark'}</span>
      )}
    </button>
  )
}
