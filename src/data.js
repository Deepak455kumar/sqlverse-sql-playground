export const STARTER_SQL = `SELECT department_name AS department,
  ROUND(AVG(salary), 2) AS avg_salary
FROM employees JOIN departments
  USING (department_id)
GROUP BY department_name
ORDER BY avg_salary DESC;`;

export const TABLES = ['employees', 'departments', 'orders', 'customers'];
export const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

const departments = [
  [1, 'Engineering', 'Bengaluru', 128500],
  [2, 'Product', 'Mumbai', 116200],
  [3, 'Marketing', 'Pune', 98750],
  [4, 'HR', 'Delhi', 86400],
];
const cities = ['Bengaluru', 'Mumbai', 'Pune', 'Delhi', 'Hyderabad', 'Chennai', 'Kolkata', 'Ahmedabad'];
const firstNames = ['Aarav', 'Meera', 'Ishaan', 'Diya', 'Kabir', 'Naina', 'Rohan', 'Tara', 'Arjun', 'Ira', 'Vivaan', 'Anika'];
const surnames = ['Sethi', 'Iyer', 'Kapoor', 'Shah'];
const date = (year, month, day) => [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
const literal = (value) => typeof value === 'number' ? String(value) : "'" + value.replaceAll("'", "''") + "'";
const values = (rows) => rows.map((row) => '(' + row.map(literal).join(', ') + ')').join(',\n');

const employees = departments.flatMap(([id, , , salary]) =>
  firstNames.map((name, index) => [
    (id - 1) * firstNames.length + index + 1, name + ' ' + surnames[id - 1], id,
    salary + (index - 5.5) * 7000, date(2020 + index % 5, (index + id) % 12 + 1, 3 + index * 2),
    cities[(id + index) % cities.length],
  ]),
);
const customers = Array.from({ length: 32 }, (_, i) => [
  i + 1, ['Neem', 'River', 'Copper', 'Indigo', 'Sunbird', 'Cedar', 'Monsoon', 'Lotus'][i % 8] + ' ' +
    ['Office', 'Market', 'Studio', 'Collective'][Math.floor(i / 8)],
  cities[i % cities.length], ['Retail', 'Small Business', 'Enterprise'][i % 3], date(2023 + i % 2, i % 12 + 1, i % 24 + 1),
]);
const orders = Array.from({ length: 96 }, (_, i) => [
  1001 + i, 1 + (i * 9) % 28, date(2025, Math.floor(i / 8) + 1, 2 + (i % 8) * 3),
  (75 + i * 113 % 4800) * 3.25, ['Delivered', 'Delivered', 'Pending', 'Delivered', 'Cancelled'][i % 5],
]);

export const SEED_SQL = `
CREATE TABLE departments (department_id INTEGER PRIMARY KEY, department_name VARCHAR NOT NULL, location VARCHAR NOT NULL);
CREATE TABLE employees (emp_id INTEGER PRIMARY KEY, name VARCHAR NOT NULL,
  department_id INTEGER NOT NULL REFERENCES departments(department_id),
  salary INTEGER NOT NULL CHECK (salary > 0), join_date DATE NOT NULL, city VARCHAR NOT NULL);
CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, customer_name VARCHAR NOT NULL, city VARCHAR NOT NULL,
  segment VARCHAR NOT NULL, signup_date DATE NOT NULL);
CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(customer_id),
  order_date DATE NOT NULL, amount DECIMAL(12,2) NOT NULL CHECK (amount > 0), status VARCHAR NOT NULL);
INSERT INTO departments VALUES ${values(departments.map((row) => row.slice(0, 3)))};
INSERT INTO employees VALUES ${values(employees)};
INSERT INTO customers VALUES ${values(customers)};
INSERT INTO orders VALUES ${values(orders)};`;

const lesson = (topic, explanation, outcome, sql) => ({ topic, explanation, outcome, sql });
export const LESSONS = [
  [
    lesson('SELECT', 'Choose which columns appear in your results. An alias gives a result column a clearer name.', 'Project columns and give one an alias.', 'SELECT name AS employee, salary FROM employees;'),
    lesson('FROM', 'FROM identifies the relation that supplies the input rows. An alias gives it a shorter name within the query.', 'Read rows from a named table.', 'SELECT c.customer_name, c.city FROM customers AS c;'),
    lesson('WHERE', 'WHERE keeps rows where a condition is true. Combine conditions with AND or OR.', 'Filter Indian employees by city and salary.', "SELECT name, salary FROM employees WHERE city = 'Mumbai' AND salary >= 90000;"),
    lesson('ORDER BY', 'ORDER BY sorts output rows. Sort keys are applied left to right and DESC reverses a key.', 'Break salary ties with a second sort key.', 'SELECT name, salary FROM employees ORDER BY salary DESC, name;'),
    lesson('LIMIT', 'LIMIT caps the number of returned rows. Pair it with ORDER BY when you need a reproducible top-N result.', 'Return the five biggest recorded orders.', 'SELECT order_id, amount FROM orders ORDER BY amount DESC, order_id LIMIT 5;'),
    lesson('DISTINCT', 'DISTINCT removes duplicate combinations across the selected columns.', 'List each customer city once.', 'SELECT DISTINCT city FROM customers ORDER BY city;'),
    lesson('Basic aggregate functions', 'COUNT, SUM, AVG, MIN and MAX summarize input rows. COUNT(*) counts rows, while COUNT(column) skips NULL values.', 'Summarize the order table in one row.', 'SELECT COUNT(*) AS order_count, ROUND(AVG(amount), 2) AS average_order, MAX(amount) AS largest_order FROM orders;'),
  ],
  [
    lesson('GROUP BY', 'GROUP BY creates one group for each combination of key values. Aggregates then summarize individual groups.', 'Calculate a department-level average with a join.', STARTER_SQL),
    lesson('HAVING', 'HAVING filters groups after aggregation. Use WHERE for filters that apply to individual input rows.', 'Keep groups with at least ten orders.', 'SELECT status, COUNT(*) AS order_count FROM orders GROUP BY status HAVING COUNT(*) >= 10;'),
    lesson('INNER JOIN', 'INNER JOIN returns matching rows from two inputs. Define the relationship with ON.', 'Connect employee records to department names.', 'SELECT e.name, d.department_name FROM employees e INNER JOIN departments d ON e.department_id = d.department_id;'),
    lesson('LEFT JOIN', 'LEFT JOIN retains each left-side row. Missing matches contribute NULL values from the right side.', 'Find customers who have never ordered.', 'SELECT c.customer_name FROM customers c LEFT JOIN orders o ON c.customer_id = o.customer_id WHERE o.order_id IS NULL;'),
    lesson('Subqueries', 'A subquery supplies a value or a relation to another query. A scalar subquery must yield at most one row.', 'Compare individual salaries with the company average.', 'SELECT name, salary FROM employees WHERE salary > (SELECT AVG(salary) FROM employees);'),
    lesson('CASE', 'CASE evaluates conditions in order and returns the matching expression. ELSE handles rows where no condition is true.', 'Create readable order size bands.', "SELECT order_id, amount, CASE WHEN amount >= 10000 THEN 'Large' ELSE 'Standard' END AS order_size FROM orders;"),
    lesson('Date functions', 'DATE_TRUNC buckets dates at a calendar boundary. Grouping by month is useful for comparing activity over time.', 'Summarize monthly order activity.', "SELECT DATE_TRUNC('month', order_date) AS month, COUNT(*) AS order_count FROM orders GROUP BY month ORDER BY month;"),
  ],
  [
    lesson('Common Table Expressions', 'A WITH clause names intermediate relations. Use a CTE to give each step in a query a clear purpose.', 'Calculate customer totals before filtering them.', 'WITH totals AS (\n  SELECT customer_id, SUM(amount) AS spend FROM orders GROUP BY customer_id\n)\nSELECT * FROM totals WHERE spend > 25000 ORDER BY spend DESC;'),
    lesson('Window functions', 'Window functions calculate over a set of related rows while preserving one output row per input row.', 'Show each employee with their department average.', 'SELECT name, salary, ROUND(AVG(salary) OVER (PARTITION BY department_id), 2) AS dept_avg FROM employees;'),
    lesson('ROW_NUMBER', 'ROW_NUMBER assigns a unique sequential number within each partition. Add a tie-breaker to make ranking deterministic.', 'Number employees by salary within each department.', 'SELECT name, department_id, ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC, emp_id) AS position FROM employees;'),
    lesson('RANK', 'RANK gives ties the same position and leaves gaps after tied rows.', 'See salary ties and their effect on rank.', 'SELECT name, salary, RANK() OVER (ORDER BY salary DESC) AS salary_rank FROM employees;'),
    lesson('DENSE_RANK', 'DENSE_RANK gives ties the same position and uses consecutive distinct ranks.', 'Rank equal monthly salaries without gaps.', 'SELECT name, salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS salary_rank FROM employees;'),
    lesson('Running totals', 'A window frame can include every earlier row and the current row. Order the frame with a stable key.', 'Accumulate order amounts in date order.', 'SELECT order_id, order_date, amount, SUM(amount) OVER (ORDER BY order_date, order_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total FROM orders ORDER BY order_date, order_id;'),
    lesson('Conditional aggregation', 'An aggregate can summarize selected rows with FILTER, or use CASE inside its argument.', 'Count delivered orders alongside the full order count.', "SELECT COUNT(*) AS all_orders, COUNT(*) FILTER (WHERE status = 'Delivered') AS delivered_orders FROM orders;"),
  ],
].flatMap((group, level) => group.map((item, index) => ({ ...item, id: level + '-' + index, level: LEVELS[level] })));

const challenge = (id, level, title, description, columns, hint, reference, ordered = false) =>
  ({ id, level: LEVELS[level], title, description, columns, hint, reference, ordered });
export const CHALLENGES = [
  challenge('high-earners', 0, 'High earners', 'Find employees earning more than ₹50,000 per month.', ['name', 'salary'], 'Filter salary with WHERE.', 'SELECT name, salary FROM employees WHERE salary > 50000;'),
  challenge('city-list', 0, 'Customer cities', 'List the unique cities in the customer table.', ['city'], 'DISTINCT removes duplicate selected values.', 'SELECT DISTINCT city FROM customers;'),
  challenge('largest-orders', 0, 'Largest orders', 'Show the five highest-value orders, largest first. Break ties by ascending order ID.', ['order_id', 'amount'], 'Use two sort keys and LIMIT.', 'SELECT order_id, amount FROM orders ORDER BY amount DESC, order_id LIMIT 5;', true),
  challenge('delivered', 0, 'Delivered orders', 'Count orders with the Delivered status.', ['delivered_count'], 'Filter by status before applying COUNT(*).', "SELECT COUNT(*) AS delivered_count FROM orders WHERE status = 'Delivered';"),
  challenge('top-departments', 1, 'Top 3 departments', 'Find the top 3 departments with the highest average salary from the employees table. Round to two decimal places and sort highest first.', ['department', 'avg_salary'], 'Join employees to departments, group by department name, and use LIMIT.', STARTER_SQL.replace(/;$/, '\nLIMIT 3;'), true),
  challenge('without-orders', 1, 'Customers without orders', 'Find customers who have placed zero orders.', ['customer_id', 'customer_name'], 'LEFT JOIN, then check the order ID for NULL.', 'SELECT c.customer_id, c.customer_name FROM customers c LEFT JOIN orders o ON c.customer_id = o.customer_id WHERE o.order_id IS NULL;'),
  challenge('popular-cities', 1, 'City groups', 'Show cities with at least six employees and report their headcounts.', ['city', 'employee_count'], 'Use HAVING with COUNT(*).', 'SELECT city, COUNT(*) AS employee_count FROM employees GROUP BY city HAVING COUNT(*) >= 6;'),
  challenge('above-average', 1, 'Above-average salaries', 'Return employees whose salary exceeds the overall employee average.', ['emp_id', 'salary'], 'Use a scalar subquery to calculate the average.', 'SELECT emp_id, salary FROM employees WHERE salary > (SELECT AVG(salary) FROM employees);'),
  challenge('department-rank', 2, 'Department salary ranks', 'Rank employees by descending salary in each department. Give salary ties the same rank with gaps.', ['emp_id', 'department_id', 'salary_rank'], 'Use RANK() OVER with PARTITION BY department_id.', 'SELECT emp_id, department_id, RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) AS salary_rank FROM employees;'),
  challenge('running-revenue', 2, 'Running order total', 'Accumulate order amounts by order date, breaking ties by order ID. Return rows in that same order.', ['order_id', 'running_total'], 'Use SUM(amount) OVER with an explicit ROWS frame.', 'SELECT order_id, SUM(amount) OVER (ORDER BY order_date, order_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total FROM orders ORDER BY order_date, order_id;', true),
  challenge('delivery-counts', 2, 'Customer delivery counts', 'Show every customer with their count of delivered orders, including customers with zero deliveries.', ['customer_id', 'delivered_count'], 'Use LEFT JOIN and a filtered COUNT of the right-side order ID.', "SELECT c.customer_id, COUNT(o.order_id) FILTER (WHERE o.status = 'Delivered') AS delivered_count FROM customers c LEFT JOIN orders o ON c.customer_id = o.customer_id GROUP BY c.customer_id;"),
  challenge('top-employee', 2, 'Department leaders', 'Return the highest-paid employee per department. Resolve ties using the lowest employee ID.', ['department_id', 'emp_id'], 'Use ROW_NUMBER in a CTE and filter the first position.', 'WITH ranked AS (SELECT department_id, emp_id, ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC, emp_id) AS position FROM employees) SELECT department_id, emp_id FROM ranked WHERE position = 1;'),
];

export const DAILY_CHALLENGE = CHALLENGES.find((item) => item.id === 'top-departments');
export const lessonStarter = (challengeItem) => '-- ' + challengeItem.title + '\n-- Return: ' + challengeItem.columns.join(', ') + '\n\n';
