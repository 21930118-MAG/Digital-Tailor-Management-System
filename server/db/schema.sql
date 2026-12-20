-- MySQL 8.4, InnoDB. The application stores instants in UTC.
CREATE TABLE IF NOT EXISTS customers (
  customer_id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  email VARCHAR(254) NOT NULL DEFAULT '',
  notes TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CHECK (phone <> '' OR email <> '')
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_accounts (
  account_id VARCHAR(64) PRIMARY KEY,
  customer_id VARCHAR(64) UNIQUE,
  email VARCHAR(254) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  staff_phone VARCHAR(40) NOT NULL DEFAULT '',
  avatar MEDIUMBLOB,
  role ENUM('customer','helper','senior') NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  session_version INT UNSIGNED NOT NULL DEFAULT 1,
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
  CHECK ((role='customer' AND customer_id IS NOT NULL) OR
         (role IN ('helper','senior') AND customer_id IS NULL))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS designs (
  design_id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(100) NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  archived BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fabrics (
  fabric_id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  material VARCHAR(100) NOT NULL,
  color VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  price_per_m DECIMAL(10,2) NOT NULL,
  reorder_level_m DECIMAL(10,2) NOT NULL,
  CHECK (price_per_m > 0 AND reorder_level_m >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  order_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  design_id VARCHAR(64),
  created_by_account_id VARCHAR(64) NOT NULL,
  assigned_account_id VARCHAR(64),
  order_reference VARCHAR(48) NOT NULL UNIQUE,
  order_type ENUM('custom_tailoring','repair_or_alteration','fabric_sale') NOT NULL,
  channel ENUM('web','in_store') NOT NULL,
  status ENUM('draft','submitted','awaiting_garment','garment_received','queued','in_progress',
    'ready_for_fitting','adjustments_required','ready_for_collection','collected','on_hold','cancelled') NOT NULL,
  garment VARCHAR(255) NOT NULL,
  intake_method VARCHAR(40) NOT NULL,
  notes TEXT NOT NULL,
  expected_completion_date DATE,
  agreed_total DECIMAL(12,2),
  currency_code CHAR(3) NOT NULL DEFAULT 'USD',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  collected_at DATETIME(3),
  request_key VARCHAR(100),
  UNIQUE (created_by_account_id, request_key),
  INDEX (assigned_account_id,status),
  INDEX (status,expected_completion_date),
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
  FOREIGN KEY (design_id) REFERENCES designs(design_id),
  FOREIGN KEY (created_by_account_id) REFERENCES user_accounts(account_id),
  FOREIGN KEY (assigned_account_id) REFERENCES user_accounts(account_id),
  CHECK (agreed_total IS NULL OR agreed_total > 0),
  CHECK ((status='collected') = (collected_at IS NOT NULL)),
  CHECK (order_type <> 'fabric_sale' OR (agreed_total IS NOT NULL AND expected_completion_date IS NULL))
) ENGINE=InnoDB AUTO_INCREMENT=1001;

CREATE TABLE IF NOT EXISTS measurements (
  measurement_id VARCHAR(64) PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  recorded_by_account_id VARCHAR(64) NOT NULL,
  measure_name VARCHAR(64) NOT NULL,
  value_cm DECIMAL(10,2) NOT NULL,
  revision_no INT UNSIGNED NOT NULL,
  recorded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (order_id,measure_name,revision_no),
  FOREIGN KEY (order_id) REFERENCES orders(order_id),
  FOREIGN KEY (recorded_by_account_id) REFERENCES user_accounts(account_id),
  CHECK (value_cm > 0 AND revision_no > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fittings (
  fitting_id VARCHAR(64) PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  recorded_by_account_id VARCHAR(64) NOT NULL,
  scheduled_at DATETIME,
  attended_at DATETIME(3),
  outcome ENUM('scheduled','approved','adjustments_required','no_show','cancelled') NOT NULL,
  feedback TEXT NOT NULL,
  recorded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX (scheduled_at,outcome),
  FOREIGN KEY (order_id) REFERENCES orders(order_id),
  FOREIGN KEY (recorded_by_account_id) REFERENCES user_accounts(account_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_events (
  event_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  recorded_by_account_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  occurred_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  from_status VARCHAR(40),
  to_status VARCHAR(40),
  prior_date DATE,
  new_date DATE,
  note TEXT NOT NULL,
  INDEX (order_id,occurred_at),
  FOREIGN KEY (order_id) REFERENCES orders(order_id),
  FOREIGN KEY (recorded_by_account_id) REFERENCES user_accounts(account_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_fabric_lines (
  line_id VARCHAR(64) PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  fabric_id VARCHAR(64) NOT NULL,
  quantity_m DECIMAL(10,2) NOT NULL,
  unit_price_per_m DECIMAL(10,2),
  UNIQUE (line_id,fabric_id),
  FOREIGN KEY (order_id) REFERENCES orders(order_id),
  FOREIGN KEY (fabric_id) REFERENCES fabrics(fabric_id),
  CHECK (quantity_m > 0 AND (unit_price_per_m IS NULL OR unit_price_per_m > 0))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_movements (
  movement_id VARCHAR(64) PRIMARY KEY,
  fabric_id VARCHAR(64) NOT NULL,
  line_id VARCHAR(64),
  recorded_by_account_id VARCHAR(64) NOT NULL,
  movement_type ENUM('opening_stock','delivery','consumption','correction','reservation','release','cut','sale') NOT NULL,
  occurred_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  on_hand_delta_m DECIMAL(10,2) NOT NULL,
  reserved_delta_m DECIMAL(10,2) NOT NULL,
  reason TEXT NOT NULL,
  request_key VARCHAR(100),
  UNIQUE (recorded_by_account_id,request_key),
  UNIQUE (line_id,movement_type),
  INDEX (fabric_id,occurred_at),
  FOREIGN KEY (fabric_id) REFERENCES fabrics(fabric_id),
  FOREIGN KEY (line_id,fabric_id) REFERENCES order_fabric_lines(line_id,fabric_id),
  FOREIGN KEY (recorded_by_account_id) REFERENCES user_accounts(account_id),
  CHECK (
    (line_id IS NULL AND reserved_delta_m=0 AND (
      (movement_type IN ('opening_stock','delivery') AND on_hand_delta_m>0) OR
      (movement_type='consumption' AND on_hand_delta_m<0) OR
      (movement_type='correction' AND on_hand_delta_m<>0))) OR
    (line_id IS NOT NULL AND (
      (movement_type='reservation' AND on_hand_delta_m=0 AND reserved_delta_m>0) OR
      (movement_type='release' AND on_hand_delta_m=0 AND reserved_delta_m<0) OR
      (movement_type IN ('cut','sale') AND on_hand_delta_m<0 AND reserved_delta_m=on_hand_delta_m)))
  )
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  payment_id VARCHAR(64) PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  recorded_by_account_id VARCHAR(64) NOT NULL,
  entry_type ENUM('payment','refund') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  method ENUM('cash','card','bank_transfer') NOT NULL,
  receipt_reference VARCHAR(150),
  paid_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  request_key VARCHAR(100) NOT NULL,
  UNIQUE (recorded_by_account_id,request_key),
  INDEX (order_id,paid_at),
  FOREIGN KEY (order_id) REFERENCES orders(order_id),
  FOREIGN KEY (recorded_by_account_id) REFERENCES user_accounts(account_id),
  CHECK (amount > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tracking_links (
  tracking_link_id VARCHAR(64) PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  token_hash BINARY(32) NOT NULL UNIQUE,
  issued_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3),
  INDEX (order_id,issued_at),
  FOREIGN KEY (order_id) REFERENCES orders(order_id),
  CHECK (expires_at > issued_at)
) ENGINE=InnoDB;
