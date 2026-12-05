import GradientText from "./GradientText";

const users = ["Serafim", "Yuneko", "Manman", "Kenzi", "Vence", "Xtian"];

export default function Credits() {
  return (
    <div style={{ textAlign: "center" }}>
      <div>Developed by</div>
      <GradientText as="h2" glow speed={5}>Jubilee</GradientText>

      <div>Users</div>
      {users.map((u, i) => (
        <GradientText key={u} glow speed={4 + i * 0.4} style={{ margin: "0 6px", fontWeight: 700 }}>
          {u}
        </GradientText>
      ))}
    </div>
  );
}
