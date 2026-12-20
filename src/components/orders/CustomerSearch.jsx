import { useState, useEffect, useId, useRef } from "react";
import { CheckCircle2, Search, ChevronRight } from "lucide-react";
import { customerService } from "../../services/customerService.js";
import { Notice } from "../ui/Common.jsx";

export default function CustomerSearch({ customer, onSelect }) {
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const input = useRef(null);
  const results = useId();
  const term = keyword.trim();
  useEffect(() => {
    if (customer || !term) return;
    let active = true;
    const timeout = setTimeout(() => {
      customerService
        .search(term, page)
        .then((data) => {
          if (active) setResult(data);
        })
        .catch((err) => {
          if (active) setError(err.message);
        });
    }, 200);
    return () => {
      clearTimeout(timeout);
      active = false;
    };
  }, [term, page, customer]);

  function search(next, number = 0) {
    if (next.trim() !== term || page !== number) {
      setResult(null);
      setError("");
    }
    setKeyword(next);
    setPage(number);
  }
  if (customer)
    return (
      <div className="chosen-contact">
        <CheckCircle2 size={20} aria-hidden />
        <div>
          <strong>{customer.name}</strong>
          <small>
            {[customer.phone, customer.email].filter(Boolean).join(" · ")}
          </small>
        </div>
        <button
          className="text-link"
          type="button"
          onClick={() => {
            onSelect(null);
            search("");
            requestAnimationFrame(() => input.current?.focus());
          }}
        >
          Change Customer
        </button>
      </div>
    );
  return (
    <div className="customer-search">
      <label className="search-field">
        <Search size={19} aria-hidden />
        <input
          ref={input}
          type="search"
          aria-label="Search Customers"
          placeholder="Search name, phone or email"
          autoComplete="off"
          aria-controls={results}
          maxLength={254}
          value={keyword}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "ArrowDown") {
              e.preventDefault();
              document
                .getElementById(results)
                ?.querySelector("button")
                ?.focus();
            }
          }}
        />
      </label>
      <div id={results}>
        <small role="status">
          {!term
            ? "Search for a customer before saving the order."
            : error
              ? ""
              : !result
                ? "Searching…"
                : !result.items.length
                  ? "No matches. Try another search or choose New Contact."
                  : "Select a customer below."}
        </small>
        {error && <Notice error>{error}</Notice>}
        {result?.items.map((item) => (
          <button
            key={item.id}
            type="button"
            className="contact-result"
            onClick={() => onSelect(item)}
          >
            <span>
              <strong>{item.name}</strong>
              <small>
                {[item.phone, item.email].filter(Boolean).join(" · ")}
              </small>
            </span>
            <ChevronRight aria-hidden size={18} />
          </button>
        ))}
        {result && (page > 0 || result.more) && (
          <div className="row-between">
            <button
              className="text-link"
              type="button"
              disabled={!page}
              onClick={() => search(keyword, page - 1)}
            >
              Previous
            </button>
            <small>Page {page + 1}</small>
            <button
              className="text-link"
              type="button"
              disabled={!result.more}
              onClick={() => search(keyword, page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
