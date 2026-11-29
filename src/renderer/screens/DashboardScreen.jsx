import { Button, Card, PageHeading, Text } from "../ui.jsx";

export function DashboardScreen({ days = [], onClose }) {
  const maximum = Math.max(1, ...days.map((day) => Number(day.count) || 0));
  return (
    <section id="dashboard-view" className="screen">
      <PageHeading title="Attendance trends" detail="Recorded on this device"
        action={<Button id="dashboard-close" onClick={onClose}><Text>Back</Text></Button>} />
      <Card className="trend-frame">
        {days.length > 0 ? <div id="trend" className={days.length === 1 ? "trend trend-single" : "trend"}>
          {days.map((day, index) => <div className="trend-day" key={index}>
            <div className="trend-value">
              <strong dir="ltr">{day.count}</strong>
              {days.length > 1 && <div className="trend-bar" style={{ blockSize: Math.max(0, day.count / maximum * 85) + "%" }} />}
            </div>
            {days.length === 1 && <span><Text>Students present</Text></span>}
            <span className="trend-label" dir="auto">{day.label}</span>
          </div>)}
        </div> : <p id="trend-empty" className="empty"><Text>No attendance history yet.</Text></p>}
      </Card>
    </section>
  );
}
