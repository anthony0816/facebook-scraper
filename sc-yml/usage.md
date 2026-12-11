# What to declare here 

Using yml files you can declare automations to execute several scripts at once: 
> example.yml

``` yml
runner: scraper
scripts:
  - "{{runner}} profile:list"
  - "{{runner}} status:count"
  - "{{runner}} public:multi:edge -depurator muebles_habana -batch-limit 14"
  - node "{{cli}}" public:multi:edge -depurator muebles_habana -batch-limit 14

```

Then run then with 

``` bash 
scraper sc filename.yml   
```

But if you specify  -f then the **scraper sc** comand is going to search the file in the current directory

``` bash 
scraper sc -f filename.yml 
```