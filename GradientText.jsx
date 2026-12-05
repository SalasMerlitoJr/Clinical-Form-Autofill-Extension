import "./GradientText.css";

/**
 * Animated gradient text.
 *
 * <GradientText colors={["#4daafc", "#74bbff", "#ffffff"]} speed={4}>
 *   Jubilee
 * </GradientText>
 */
export default function GradientText({
  children,
  as: Tag = "span",
  colors = ["#4daafc", "#a8d4ff", "#ffffff", "#74bbff", "#4daafc"],
  speed = 4, // seconds for one full sweep
  direction = "horizontal", // "horizontal" | "vertical" | "diagonal"
  glow = false, // soft glow behind the text
  className = "",
  style,
  ...rest
}) {
  const angle = { horizontal: "90deg", vertical: "180deg", diagonal: "135deg" }[direction] || "90deg";
  const gradient = `linear-gradient(${angle}, ${[...colors, colors[0]].join(", ")})`;

  return (
    <Tag
      className={`gradient-text ${glow ? "gradient-text--glow" : ""} ${className}`.trim()}
      style={{
        backgroundImage: gradient,
        animationDuration: `${speed}s`,
        ...style,
      }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
