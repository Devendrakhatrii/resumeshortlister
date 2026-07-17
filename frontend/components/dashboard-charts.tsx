"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const scoreData = [
  { range: "0-20", value: 4 },
  { range: "21-40", value: 8 },
  { range: "41-60", value: 14 },
  { range: "61-80", value: 20 },
  { range: "81-100", value: 11 },
];

const recommendationData = [
  { name: "Strong Hire", value: 6, color: "#20b7a8" },
  { name: "Hire", value: 12, color: "#7dd3fc" },
  { name: "Review", value: 17, color: "#f59e0b" },
  { name: "No Hire", value: 5, color: "#fb7185" },
];

const skillsData = [
  { skill: "Python", value: 21 },
  { skill: "FastAPI", value: 17 },
  { skill: "SQL", value: 19 },
  { skill: "ML", value: 13 },
  { skill: "Docker", value: 15 },
];

export function DashboardCharts() {
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <section className="glass-panel rounded-3xl p-5 xl:col-span-2">
        <div className="mb-4">
          <p className="text-sm text-slate-400">Score distribution</p>
          <h2 className="font-display text-xl font-semibold">
            Match score histogram
          </h2>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={scoreData}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(255,255,255,0.08)"
              />
              <XAxis dataKey="range" stroke="#a7b5c7" />
              <YAxis stroke="#a7b5c7" />
              <Tooltip
                contentStyle={{
                  background: "#0c1729",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              />
              <Bar dataKey="value" fill="#20b7a8" radius={[10, 10, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="glass-panel rounded-3xl p-5">
        <div className="mb-4">
          <p className="text-sm text-slate-400">Recommendation split</p>
          <h2 className="font-display text-xl font-semibold">
            Hiring outcomes
          </h2>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={recommendationData}
                dataKey="value"
                nameKey="name"
                innerRadius={55}
                outerRadius={90}
                paddingAngle={3}
              >
                {recommendationData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  background: "#0c1729",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="glass-panel rounded-3xl p-5 xl:col-span-3">
        <div className="mb-4">
          <p className="text-sm text-slate-400">Skills frequency</p>
          <h2 className="font-display text-xl font-semibold">
            Most matched capabilities
          </h2>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={skillsData} layout="vertical">
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(255,255,255,0.08)"
              />
              <XAxis type="number" stroke="#a7b5c7" />
              <YAxis
                dataKey="skill"
                type="category"
                stroke="#a7b5c7"
                width={90}
              />
              <Tooltip
                contentStyle={{
                  background: "#0c1729",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              />
              <Bar dataKey="value" fill="#f59e0b" radius={[0, 10, 10, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
