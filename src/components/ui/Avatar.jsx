export default function Avatar({ account }) {
  const initials = account.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <span aria-hidden className="avatar">
      {account.avatar ? <img src={account.avatar} alt="" /> : initials}
    </span>
  );
}
