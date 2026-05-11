all:
	clasp push

init:
	clasp create --type docs --title "Tableator"

deps:
	npm install -g @google/clasp
	clasp login
