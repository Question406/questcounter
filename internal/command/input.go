package command

import "github.com/Question406/questcounter/internal/schedule"

// Task describes a new task. An omitted assignee inherits the board default.
type Task struct {
	Title            string
	Description      string
	Category         string
	Assignee         *string
	Due              string
	DependsOnTaskIds []int64
	DependsOnIndexes []int
}

// Verification records one check submitted with task evidence.
type Verification struct{ Name, Result, Detail string }

// Input is the client wire format. Field order and JSON tags also determine
// the stored creation receipt for a retry. Append optional fields with omitempty.
type Input struct {
	ReplaceAlerts bool         `json:",omitempty"`
	UndoKey       string       `json:",omitempty"`
	ViewID        int64        `json:",omitempty"`
	View          *BoardFilter `json:",omitempty"`

	DraftKey string `json:",omitempty"`

	Selection    []SelectedTask `json:",omitempty"`
	Plan         *string        `json:",omitempty"`
	ExperimentID int64          `json:",omitempty"`
	Experiment   *Experiment    `json:",omitempty"`
	ResourceID   int64          `json:",omitempty"`
	PlanEnd      *string        `json:",omitempty"`
	PlanDate     string         `json:",omitempty"`
	Pinned       *bool          `json:",omitempty"`
	ItemID       int64          `json:",omitempty"`
	Checked      *bool          `json:",omitempty"`
	Person       string         `json:",omitempty"`
	FirstAt      string         `json:",omitempty"`
	Timezone     string         `json:",omitempty"`

	FutureOnly          bool
	ProgressDate        string
	Supersedes          *int64
	RestoreRules        bool
	TaskVersion         *int64
	ReviewDate          string
	ChannelID, Attempts int64
	URL                 string
	Archived            bool
	Minutes             int
	DeliveryIDs         []int64

	RequestID        string
	ProjectID        int64
	TaskID           int64
	KnowledgeID      int64
	ExpectedRevision int64
	RuleID           int64
	DeliveryID       int64

	ProjectName  string
	Name         string
	Title        string
	Kind         string
	Content      string
	CreatedBy    string
	SourceCommit string
	Description  *string
	Category     *string
	Assignee     *string
	Due          *string

	SourceTaskID                         *int64
	Tags                                 []string
	Tasks                                []Task
	PrerequisiteTaskIDs, BlockingTaskIDs []int64

	Status              string
	Note                string
	ClaimToken          string
	Detail              string
	ReasonType          string
	Summary             string
	ChangedFiles        string
	CommitRef           string
	VerificationResults []Verification
	ExpectedVersion     *int64
	Version             *int64
	BoardVersion        *int64
	BeforeID            *int64
	AfterID             *int64

	Rule    *schedule.Spec
	Enabled bool

	Icon  *string    `json:",omitempty"`
	Color *string    `json:",omitempty"`
	Plans []PlanMove `json:",omitempty"`
}

// PlanMove moves the start of one plan, preserving its inclusive duration.
type PlanMove struct {
	TaskID, ExpectedVersion int64
	PlanDate                string
}

// BoardFilter stores a named set of project board filters.
type BoardFilter struct {
	Search   string `json:"search"`
	Category string `json:"category"`
	Owner    string `json:"owner"`

	Status string `json:"status"`
	Body   bool   `json:"body"`
	Sort   string `json:"sort"`
}

// AlertVersion identifies a pending alert at the time of selection.
type AlertVersion struct{ ID, Version int64 }

// SelectedTask carries the task and reminder versions checked by a batch edit.
type SelectedTask struct {
	Alerts      []AlertVersion
	ID, Version int64
	ClaimToken  string
}

// Experiment holds the research protocol and observations for one run.
type Experiment struct {
	Day           string
	Hypothesis    string
	Configuration string
	Baseline      string
	Metrics       string
	Criteria      string
	Results       string
	GPU           string
	Wandb         string
	Conclusion    string
	NextStep      string
	GPUHours      *float64
}
