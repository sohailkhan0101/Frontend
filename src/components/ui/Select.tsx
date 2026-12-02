import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { usePreferences } from "../../stores/preferences";
import { Check, ChevronDown } from "lucide-react";
type Option = {
  value: string;
  label: string;
  searchText?: string;
  disabled: boolean;
};
type OptionProps = {
  "data-search"?: string;
  value?: string;
  children?: ReactNode;
  disabled?: boolean;
};

/** Select-only combobox. Focus remains on the trigger; the active option is announced. */
export function Select({
  label,
  hint,
  children,
  value,
  defaultValue,
  onValueChange,
  disabled = false,
  required = false,
  id: providedId,
  hideLabel = false,
  searchable = false,
  searchPlaceholder,
  onSearchChange,
  error,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  hideLabel?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  onSearchChange?: (search: string) => void;
  error?: string;
}) {
  const { t } = usePreferences();
  const [search, setSearch] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const keyboardScroll = useRef(false);
  const generatedId = useId();
  const id = providedId || generatedId;
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [localValue, setLocalValue] = useState(defaultValue);
  const [position, setPosition] = useState<CSSProperties>({
    visibility: "hidden",
  });
  const typeahead = useRef({ text: "", time: 0 });
  const options: Option[] = Children.toArray(children).flatMap((child) => {
    if (!isValidElement<OptionProps>(child) || child.type !== "option")
      return [];
    const label = Children.toArray(child.props.children).join("");
    return [
      {
        value: child.props.value ?? label,
        label,
        searchText: child.props["data-search"],
        disabled: !!child.props.disabled,
      },
    ];
  });
  const currentValue = value ?? localValue ?? options[0]?.value ?? "";
  const selected = options.findIndex((option) => option.value === currentValue);
  const visible = options.flatMap((option, index) =>
    !search ||
    (option.searchText ?? option.label)
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase())
      ? [index]
      : [],
  );
  const enabled = visible.filter((index) => !options[index].disabled);
  const optionSignature = JSON.stringify(options);

  function close() {
    setOpen(false);
    setSearch("");
    onSearchChange?.("");
  }
  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    setLocalValue(option.value);
    onValueChange?.(option.value);
    close();
    trigger.current?.focus({ preventScroll: true });
  }
  function computePosition(): CSSProperties {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return { visibility: "hidden" };
    const viewport = window.visualViewport;
    const height = viewport?.height ?? window.innerHeight;
    const width = viewport?.width ?? window.innerWidth;
    const offsetTop = viewport?.offsetTop ?? 0;
    const below = height + offsetTop - rect.bottom - 16;
    const above = rect.top - offsetTop - 16;
    const upward = below < 180 && above > below;
    const maxHeight = Math.max(60, Math.min(288, upward ? above : below));
    const menuWidth = Math.min(rect.width, width - 24);
    return {
      position: "fixed",
      width: menuWidth,
      left: Math.min(Math.max(12, rect.left), width - menuWidth - 12),
      top: upward ? undefined : rect.bottom + 7,
      bottom: upward ? window.innerHeight - rect.top + 7 : undefined,
      maxHeight,
    };
  }
  function show(last = false) {
    if (disabled || trigger.current?.matches(":disabled")) return;
    keyboardScroll.current = true;
    setActive(
      selected >= 0 && !options[selected].disabled
        ? selected
        : (enabled[last ? enabled.length - 1 : 0] ?? -1),
    );
    setPosition(computePosition());
    setOpen(true);
  }
  useLayoutEffect(() => {
    if (!open) return;
    function place(event?: Event) {
      if (event?.target instanceof Node && menu.current?.contains(event.target))
        return;
      setPosition(computePosition());
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    const observer = new ResizeObserver(() => place());
    if (trigger.current) observer.observe(trigger.current);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      observer.disconnect();
    };
  }, [open]);
  useLayoutEffect(() => {
    if (!open || !menu.current || !keyboardScroll.current) return;
    keyboardScroll.current = false;
    const list = menu.current;
    const option = list.querySelector<HTMLElement>(
      `[data-option-index="${active}"]`,
    );
    if (!option) return;
    const searchHeight = searchInput.current?.parentElement?.offsetHeight || 0;
    const top = option.offsetTop - searchHeight;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight;
  }, [active, open, position]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !menu.current?.contains(event.target as Node)
      )
        close();
    };
    document.addEventListener("pointerdown", outside);
    const focusOutside = (event: FocusEvent) => {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !menu.current?.contains(event.target as Node)
      )
        close();
    };
    document.addEventListener("focusin", focusOutside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", focusOutside);
    };
  }, [open]);
  useEffect(() => {
    close();
  }, [disabled, optionSignature]);
  useEffect(() => {
    if (!open || !searchable) return;
    const focusInput = () => {
      searchInput.current?.focus({ preventScroll: true });
    };
    focusInput();
    const frameId = requestAnimationFrame(focusInput);
    const timerId = setTimeout(focusInput, 0);
    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
    };
  }, [open, searchable]);
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const searching = event.target === searchInput.current;
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        close();
        trigger.current?.focus({ preventScroll: true });
      }
      return;
    }
    if (event.key === "Tab") {
      close();
      return;
    }
    if (
      ["ArrowDown", "ArrowUp", ...(!searching ? ["Home", "End"] : [])].includes(
        event.key,
      )
    ) {
      keyboardScroll.current = true;
      event.preventDefault();
      if (!open) {
        show(event.key === "ArrowUp" || event.key === "End");
        return;
      }
      const index = enabled.indexOf(active);
      setActive(
        event.key === "Home"
          ? (enabled[0] ?? -1)
          : event.key === "End"
            ? (enabled.at(-1) ?? -1)
            : (enabled[
                Math.max(
                  0,
                  Math.min(
                    enabled.length - 1,
                    index + (event.key === "ArrowDown" ? 1 : -1),
                  ),
                )
              ] ?? -1),
      );
      return;
    }
    if (event.key === "Enter" || (!searching && event.key === " ")) {
      event.preventDefault();
      if (open) choose(active >= 0 ? active : (enabled[0] ?? -1));
      else show();
      return;
    }
    if (
      !searching &&
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      const now = Date.now();
      typeahead.current = {
        text:
          now - typeahead.current.time < 700
            ? typeahead.current.text + event.key
            : event.key,
        time: now,
      };
      const search = typeahead.current.text.toLocaleLowerCase();
      const match = options.findIndex(
        (option) =>
          !option.disabled &&
          option.label.toLocaleLowerCase().startsWith(search),
      );
      if (match >= 0) {
        if (open) {
          keyboardScroll.current = true;
          setActive(match);
        } else choose(match);
      }
    }
  }
  return (
    <div className={`field custom-select ${hideLabel ? "select-compact" : ""}`}>
      <label
        id={`${id}-label`}
        htmlFor={id}
        className={hideLabel ? "sr-only" : undefined}
      >
        {label}
        {required && (
          <span className="required-mark" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      <button
        ref={trigger}
        id={id}
        type="button"
        className="select-trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-listbox` : undefined}
        aria-labelledby={`${id}-label`}
        aria-describedby={
          error ? `${id}-error` : hint ? `${id}-hint` : undefined
        }
        aria-invalid={!!error || undefined}
        aria-required={required || undefined}
        aria-activedescendant={
          open && active >= 0 ? `${id}-option-${active}` : undefined
        }
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
      >
        <span className={!currentValue ? "select-placeholder" : ""}>
          {options[selected]?.label || options[0]?.label}
        </span>
        <ChevronDown size={17} />
      </button>
      {error && (
        <p className="field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {open &&
        createPortal(
          <div
            ref={menu}
            className={`select-menu ${hideLabel ? "select-menu-compact" : ""}`}
            style={position}
          >
            {searchable && (
              <div className="select-search">
                <input
                  ref={searchInput}
                  autoFocus
                  type="search"
                  value={search}
                  aria-label={`${t("selectSearch")}: ${label}`}
                  placeholder={searchPlaceholder ?? t("selectSearch")}
                  role="combobox"
                  aria-expanded={open}
                  aria-controls={`${id}-listbox`}
                  aria-activedescendant={
                    active >= 0 ? `${id}-option-${active}` : undefined
                  }
                  onKeyDown={onKeyDown}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    onSearchChange?.(event.target.value);
                    setActive(-1);
                    if (menu.current) menu.current.scrollTop = 0;
                  }}
                />
              </div>
            )}
            <div
              id={`${id}-listbox`}
              role="listbox"
              aria-labelledby={`${id}-label`}
            >
              {visible.map((index) => {
                const option = options[index];
                return (
                  <div
                    key={option.value}
                    id={`${id}-option-${index}`}
                    data-option-index={index}
                    role="option"
                    aria-selected={index === selected}
                    aria-disabled={option.disabled || undefined}
                    className={`select-option ${active === index ? "active" : ""}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onPointerMove={() => {
                      if (!option.disabled) setActive(index);
                    }}
                    onClick={() => choose(index)}
                  >
                    <span>{option.label}</span>
                    {index === selected && <Check size={15} />}
                  </div>
                );
              })}
              {!visible.length && (
                <p className="field-hint select-empty" role="status">
                  {t("selectNoMatches")}
                </p>
              )}
            </div>
          </div>,
          trigger.current?.closest("dialog, [popover]") ?? document.body,
        )}
    </div>
  );
}
