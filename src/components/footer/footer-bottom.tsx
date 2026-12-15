
export function FooterBottom() {
  return (
    <div
      className="
        flex flex-col items-center justify-between
        gap-4 text-center
        lg:flex-row lg:gap-6 lg:text-left
      "
    >
      <p className="text-xs leading-5 text-white/50">
        © {new Date().getFullYear()} LCC Institute. All rights reserved.
      </p>

      <p className="text-xs leading-5 text-white/50">
        Made with care for LCC students.
      </p>
    </div>
  );
}
