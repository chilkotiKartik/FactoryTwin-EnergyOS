/** Page entrance for signed-in pages: sections rise in with a short stagger (CSS only, see .stagger in globals.css). */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="stagger">{children}</div>;
}
